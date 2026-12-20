/**
 * src/telemetry.js
 * 前端后台报错监控、硬件/网络指纹采集、10 分钟合并限频与自动邮件上报模块（EmailJS）
 * 沿用与 void-vacuum 完全一致的 EmailJS 上报配置
 */

const TARGET_EMAIL = 'mike940916@gmail.com';
const PROVIDER_CONFIG = {
  mode: 'emailjs',
  emailjs: {
    serviceId: 'service_d4lflha',
    templateId: 'template_cdg2tqr',
    publicKey: 'alGZk3ykoaT4YbzkI',
  },
};

const GAME_VERSION = '0.9.5';
const MAX_LOG_ENTRIES = 180;
const REPORT_COOLDOWN_MS = 10 * 60 * 1000; // 全局限制：每 10 分钟最多自动上报 1 次
const ATTACH_THRESHOLD_CHARS = 4500;
const MAX_EMAILJS_TEXT_CHARS = 18000;
const STORAGE_PENDING_KEY = 'laundry_story_pending_errors_v1';
const STORAGE_LAST_SENT_KEY = 'laundry_story_last_report_ts_v1';
const STORAGE_VERSION_KEY = 'laundry_story_telemetry_ver_v1';

class TelemetryService {
  constructor() {
    this.enabled = true;
    this.initialized = false;
    this.isSending = false;
    this.flushTimerId = null;
    this.lastReportSentAt = 0;

    this.runLogs = [];
    this.pendingErrors = [];
    this.lastLogKey = '';
    this.lastLogRepeat = 0;

    this.snapshotProvider = null;

    this.clientProfile = {
      ip: '获取中...',
      os: '未知',
      browser: '未知',
      cpu: '未知',
      memory: '未知',
      gpu: '未知',
      screen: '未知',
      userAgent: '',
    };
  }

  nowTimeStr() {
    const d = new Date();
    const pad = (n, len) => String(n).padStart(len || 2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
  }

  fileTimeStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  utf8ToBase64(str) {
    try {
      if (typeof TextEncoder === 'function' && typeof btoa === 'function') {
        const bytes = new TextEncoder().encode(str);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
      }
    } catch {
      // 忽略异常
    }
    return '';
  }

  detectBrowser(ua) {
    if (!ua) return '未知浏览器';
    const rules = [
      [/Edg\/([\d.]+)/, 'Edge'],
      [/OPR\/([\d.]+)/, 'Opera'],
      [/Chrome\/([\d.]+)/, 'Chrome'],
      [/Firefox\/([\d.]+)/, 'Firefox'],
      [/Version\/([\d.]+).*Safari/, 'Safari'],
    ];
    for (const [reg, name] of rules) {
      const m = ua.match(reg);
      if (m) return `${name} ${m[1]}`;
    }
    return ua.slice(0, 60);
  }

  detectOS(nav) {
    const ua = (nav && nav.userAgent) || '';
    const platform = (nav && nav.userAgentData && nav.userAgentData.platform) || (nav && nav.platform) || '';
    let os = platform || '未知系统';
    if (/Windows NT 10\.0/.test(ua)) os = 'Windows 10/11';
    else if (/Windows NT 6\.3/.test(ua)) os = 'Windows 8.1';
    else if (/Mac OS X ([\d_]+)/.test(ua)) os = 'macOS ' + RegExp.$1.replace(/_/g, '.');
    else if (/Android ([\d.]+)/.test(ua)) os = 'Android ' + RegExp.$1;
    else if (/iPhone|iPad/.test(ua)) os = 'iOS';
    else if (/Linux/.test(ua)) os = 'Linux';

    const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
    const touch = nav && nav.maxTouchPoints > 0 ? `触控(${nav.maxTouchPoints}点)` : '键鼠桌面端';
    return `${os} | ${isMobile ? '移动端' : 'PC'} | ${touch}`;
  }

  detectGPU() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return 'WebGL 不可用';
      let name = String(gl.getParameter(gl.RENDERER) || '标准 WebGL GPU');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '';
        const rendererName = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
        name = `${rendererName || vendor || name}`;
      }
      const loseExt = gl.getExtension('WEBGL_lose_context');
      if (loseExt) loseExt.loseContext();
      return name;
    } catch {
      return '显卡信息读取受限';
    }
  }

  getMemorySummary() {
    const nav = navigator || {};
    const parts = [];
    if (typeof nav.deviceMemory === 'number') parts.push(`设备内存约 ${nav.deviceMemory} GB`);
    else parts.push('设备内存: 未公开');

    if (performance && performance.memory) {
      const usedMB = (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
      const limitMB = (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0);
      parts.push(`JS堆占用 ${usedMB}MB / ${limitMB}MB`);
    }
    return parts.join(' | ');
  }

  initClientProfile() {
    const nav = navigator || {};
    const scr = screen || {};
    this.clientProfile.userAgent = nav.userAgent || '';
    this.clientProfile.os = this.detectOS(nav);
    this.clientProfile.browser = `${this.detectBrowser(this.clientProfile.userAgent)} (${nav.language || 'zh-CN'})`;
    this.clientProfile.cpu =
      typeof nav.hardwareConcurrency === 'number' ? `${nav.hardwareConcurrency} 逻辑核心` : '未知 CPU 核心数';
    this.clientProfile.memory = this.getMemorySummary();
    this.clientProfile.gpu = this.detectGPU();
    this.clientProfile.screen = `屏幕 ${scr.width || 0}x${scr.height || 0} (DPR=${window.devicePixelRatio || 1}) | 视口 ${window.innerWidth || 0}x${window.innerHeight || 0}`;

    if (typeof fetch === 'function') {
      (async () => {
        try {
          const r = await fetch('https://api.ipify.org?format=json');
          if (r.ok) {
            const j = await r.json();
            if (j && j.ip) {
              this.clientProfile.ip = j.ip;
              return;
            }
          }
        } catch {
          // 尝试备用
        }
        try {
          const r2 = await fetch('https://ipwho.is/');
          if (r2.ok) {
            const j2 = await r2.json();
            if (j2 && j2.ip) {
              this.clientProfile.ip = j2.city ? `${j2.ip} (${j2.country || ''} ${j2.city})` : j2.ip;
              return;
            }
          }
        } catch {
          // 离线兜底
        }
        this.clientProfile.ip = '获取失败(离线或拦截)';
      })();
    }
  }

  log(message, level = 'INFO') {
    const text = String(message || '').slice(0, 420);
    const key = `${level}|${text.split('\n')[0]}`;
    if (level === 'ERROR' && key === this.lastLogKey && this.runLogs.length > 0) {
      this.lastLogRepeat += 1;
      this.runLogs[this.runLogs.length - 1] = `[${this.nowTimeStr()}] [${level}] ${text} (连续重复 ×${this.lastLogRepeat + 1})`;
      return;
    }
    this.lastLogKey = key;
    this.lastLogRepeat = 0;
    this.runLogs.push(`[${this.nowTimeStr()}] [${level}] ${text}`);
    if (this.runLogs.length > MAX_LOG_ENTRIES) this.runLogs.shift();
  }

  formatArgs(args) {
    return Array.from(args)
      .map((item) => {
        if (item instanceof Error) return `${item.name}: ${item.message}\n${item.stack || ''}`;
        if (typeof item === 'object' && item !== null) {
          try {
            return JSON.stringify(item);
          } catch {
            return String(item);
          }
        }
        return String(item);
      })
      .join(' ');
  }

  loadPersistedQueue() {
    try {
      const savedVer = localStorage.getItem(STORAGE_VERSION_KEY);
      if (savedVer && savedVer !== GAME_VERSION) {
        // 版本号已更新：自动丢弃旧版本积压的历史报错，避免误报到新版本
        localStorage.removeItem(STORAGE_PENDING_KEY);
        localStorage.setItem(STORAGE_VERSION_KEY, GAME_VERSION);
        this.pendingErrors = [];
        return;
      }
      localStorage.setItem(STORAGE_VERSION_KEY, GAME_VERSION);

      const ts = Number(localStorage.getItem(STORAGE_LAST_SENT_KEY) || 0);
      if (Number.isFinite(ts) && ts > 0) this.lastReportSentAt = ts;
      const raw = localStorage.getItem(STORAGE_PENDING_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) this.pendingErrors = arr.slice(-40);
      }
    } catch {
      // 忽略存储受限
    }
  }

  persistQueue() {
    try {
      localStorage.setItem(STORAGE_LAST_SENT_KEY, String(this.lastReportSentAt));
      localStorage.setItem(STORAGE_PENDING_KEY, JSON.stringify(this.pendingErrors.slice(-40)));
    } catch {
      // 忽略存储受限
    }
  }

  collectSnapshot() {
    const custom = typeof this.snapshotProvider === 'function' ? this.snapshotProvider() : {};
    this.clientProfile.memory = this.getMemorySummary();
    this.clientProfile.screen = `屏幕 ${(screen && screen.width) || 0}x${(screen && screen.height) || 0} (DPR=${window.devicePixelRatio || 1}) | 视口 ${window.innerWidth || 0}x${window.innerHeight || 0}`;
    return {
      version: GAME_VERSION,
      summary: custom.summary || 'handwash',
      timestamp: new Date().toISOString(),
    };
  }

  buildHeaderBlock(snap) {
    return [
      `【游戏名称】 洗衣物语 3D (laundry-story-3d)`,
      `【版本号】 v${snap.version}`,
      `【用户IP】 ${this.clientProfile.ip}`,
      `【设备信息】 ${this.clientProfile.os} | ${this.clientProfile.screen}`,
      `【CPU / 内存】 ${this.clientProfile.cpu} | ${this.clientProfile.memory}`,
      `【显卡GPU】 ${this.clientProfile.gpu}`,
      `【浏览器】 ${this.clientProfile.browser}`,
      `【UserAgent】 ${this.clientProfile.userAgent}`,
      `【游戏状态】 ${snap.summary}`,
      `【上报时间】 ${snap.timestamp}`,
    ].join('\n');
  }

  buildBatchReport(errorList, subjectPrefix) {
    const snap = this.collectSnapshot();
    const headerBlock = this.buildHeaderBlock(snap);

    const errorLines =
      errorList.length > 0
        ? errorList
            .map(
              (item, idx) =>
                `#${idx + 1} [${item.time}] [${item.type}] (×${item.count})\n错误: ${item.message}\n堆栈:\n${item.stack || '(无堆栈)'}`
            )
            .join('\n\n')
        : '(无异常记录)';

    const fullRunLogs = this.runLogs.length > 0 ? this.runLogs.join('\n') : '(当前暂无运行日志)';

    const fullTxtDocument = [
      '========================================',
      '  洗衣物语 3D - 完整运行与报错日志',
      '========================================',
      headerBlock,
      '',
      `========== 收集到的异常汇总 (${errorList.length} 类) ==========`,
      errorLines,
      '',
      `========== 运行黑匣子日志 (${this.runLogs.length} 条) ==========`,
      fullRunLogs,
      '',
    ].join('\n');

    const isTooLong = fullTxtDocument.length > ATTACH_THRESHOLD_CHARS;
    const filename = `laundry-story-3d-v${snap.version}-${this.fileTimeStr()}.txt`;
    let attachmentDataUri = '';

    if (isTooLong) {
      const safeDoc =
        fullTxtDocument.length > 26000
          ? fullTxtDocument.slice(0, 6000) +
            '\n\n... [中间部分过长已省略，保留头部环境/报错与尾部最新日志] ...\n\n' +
            fullTxtDocument.slice(-19000)
          : fullTxtDocument;
      const b64 = this.utf8ToBase64(safeDoc);
      if (b64) attachmentDataUri = `data:text/plain;charset=utf-8;base64,${b64}`;
    }

    const bodyErrorMsg =
      headerBlock +
      '\n\n--- 异常摘要 ---\n' +
      (errorList.length > 0
        ? errorList.map((e, i) => `${i + 1}. [${e.type} ×${e.count}] ${e.message}`).join('\n').slice(0, 2000)
        : '玩家手动上报当前运行日志');

    const bodyStack = errorLines.slice(0, 3200);
    const bodyLogs = isTooLong
      ? `[日志总长 ${fullTxtDocument.length} 字符，已打包为 .txt 附件 ${filename}，以下为最新片段]\n` +
        this.runLogs.slice(-55).join('\n').slice(-MAX_EMAILJS_TEXT_CHARS)
      : fullRunLogs;

    const firstErr = errorList[0];
    const subjectTitle =
      subjectPrefix ||
      (errorList.length > 1
        ? `汇总 ${errorList.length} 类异常: ${firstErr.message.slice(0, 48)}`
        : `${firstErr.type}: ${firstErr.message.slice(0, 56)}`);

    return {
      _subject: `[洗衣物语3D v${snap.version}] ${subjectTitle}`,
      error_type: errorList.length > 1 ? `BATCH_ERRORS(${errorList.length})` : firstErr ? firstErr.type : 'MANUAL_REPORT',
      error_message: bodyErrorMsg,
      stack_trace: bodyStack,
      game_version: `v${snap.version}`,
      game_state: snap.summary,
      environment: headerBlock,
      reported_at: snap.timestamp,
      recent_run_logs: bodyLogs,
      log_filename: isTooLong ? filename : '',
      log_attachment: attachmentDataUri,
      is_attached: isTooLong && Boolean(attachmentDataUri),
      full_txt: fullTxtDocument,
    };
  }

  async postEmailJS(payload, includeAttachment) {
    const params = {
      to_email: TARGET_EMAIL,
      subject: payload._subject,
      error_type: payload.error_type,
      error_message: payload.error_message,
      stack_trace: payload.stack_trace,
      game_version: payload.game_version,
      game_state: payload.game_state,
      environment: payload.environment,
      reported_at: payload.reported_at,
      recent_run_logs: payload.recent_run_logs,
      log_filename: includeAttachment ? payload.log_filename : '',
    };
    if (includeAttachment && payload.log_attachment) {
      params.log_attachment = payload.log_attachment;
    }

    return fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: PROVIDER_CONFIG.emailjs.serviceId,
        template_id: PROVIDER_CONFIG.emailjs.templateId,
        user_id: PROVIDER_CONFIG.emailjs.publicKey,
        template_params: params,
      }),
    });
  }

  async sendPayload(payload, isManual) {
    if (typeof fetch !== 'function') return { ok: false, message: '当前浏览器不支持网络上报' };
    if (this.isSending && !isManual) return { ok: false, message: '正在上报中' };

    this.isSending = true;
    try {
      let res = await this.postEmailJS(payload, payload.is_attached);
      let usedAttachment = payload.is_attached;

      if (!res.ok && usedAttachment) {
        usedAttachment = false;
        res = await this.postEmailJS(payload, false);
      }

      if (res.ok) {
        this.lastReportSentAt = Date.now();
        this.persistQueue();
        this.log(usedAttachment ? '日志已连同 .txt 附件成功上报' : '运行与报错日志已成功上报', 'INFO');
        return {
          ok: true,
          message: usedAttachment
            ? '本局日志（含超长 .txt 附件）已成功发送至开发者后台'
            : '本局日志与设备信息已成功发送至开发者后台',
        };
      }

      const errTxt = await res.text();
      return { ok: false, message: `发送失败 (${res.status})：${errTxt.slice(0, 120)}` };
    } catch (err) {
      return { ok: false, message: `网络或跨域受限：${err && err.message ? err.message : err}` };
    } finally {
      this.isSending = false;
    }
  }

  scheduleOrFlushPending() {
    if (!this.enabled || this.pendingErrors.length === 0) return;

    const now = Date.now();
    const elapsedSinceLast = this.lastReportSentAt > 0 ? now - this.lastReportSentAt : REPORT_COOLDOWN_MS;

    if (elapsedSinceLast >= REPORT_COOLDOWN_MS) {
      if (this.flushTimerId) {
        clearTimeout(this.flushTimerId);
        this.flushTimerId = null;
      }
      const batch = this.pendingErrors.splice(0, this.pendingErrors.length);
      this.persistQueue();
      const payload = this.buildBatchReport(batch);
      this.sendPayload(payload, false).then((res) => {
        if (!res.ok) {
          this.pendingErrors = batch.concat(this.pendingErrors).slice(-40);
          this.persistQueue();
        }
      });
    } else if (!this.flushTimerId) {
      const waitMs = Math.max(1000, REPORT_COOLDOWN_MS - elapsedSinceLast);
      this.flushTimerId = setTimeout(() => {
        this.flushTimerId = null;
        this.scheduleOrFlushPending();
      }, waitMs);
    }
  }

  handleCapturedError(errorType, errorMsg, stackText) {
    const msgStr = String(errorMsg || 'Unknown error').slice(0, 600);
    const firstLine = msgStr.split('\n')[0].slice(0, 120);
    this.log(`[${errorType}] ${msgStr}`, 'ERROR');

    if (!this.enabled) return;

    const sig = `${errorType}|${firstLine}`;
    const existing = this.pendingErrors.find((e) => e.sig === sig);
    if (existing) {
      existing.count += 1;
      existing.time = this.nowTimeStr();
    } else {
      this.pendingErrors.push({
        sig,
        type: errorType,
        message: msgStr,
        stack: String(stackText || '(无堆栈)').slice(0, 1600),
        time: this.nowTimeStr(),
        count: 1,
      });
      if (this.pendingErrors.length > 40) this.pendingErrors.shift();
    }
    this.persistQueue();
    this.scheduleOrFlushPending();
  }

  init(initialEnabled = true, snapshotProvider = null) {
    this.enabled = initialEnabled !== false;
    if (snapshotProvider) this.snapshotProvider = snapshotProvider;
    if (this.initialized) return;
    this.initialized = true;

    this.initClientProfile();
    this.loadPersistedQueue();
    this.log('后台报错监控已启动（EmailJS 10 分钟合并限频）', 'INFO');

    if (this.pendingErrors.length > 0) this.scheduleOrFlushPending();

    window.addEventListener('error', (event) => {
      const msg = event.message || 'Script error';
      const stack =
        event.error && event.error.stack
          ? event.error.stack
          : `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`;
      this.handleCapturedError('window.error', msg, stack);
    });

    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason || 'Unhandled Rejection');
      const stack = reason instanceof Error ? reason.stack : '';
      this.handleCapturedError('unhandledrejection', msg, stack);
    });

    if (console && typeof console.error === 'function') {
      const origErr = console.error.bind(console);
      console.error = (...args) => {
        origErr(...args);
        const text = this.formatArgs(args);
        if (text.indexOf('[Telemetry]') === -1) {
          this.handleCapturedError('console.error', text.slice(0, 300), text);
        }
      };
    }

    if (console && typeof console.warn === 'function') {
      const origWarn = console.warn.bind(console);
      console.warn = (...args) => {
        origWarn(...args);
        this.log(this.formatArgs(args), 'WARN');
      };
    }
  }

  setEnabled(val) {
    this.enabled = Boolean(val);
    return this.enabled;
  }

  sendTestReport() {
    this.log('用户手动触发本局运行日志上报', 'INFO');
    const batch = this.pendingErrors.splice(0, this.pendingErrors.length);
    this.persistQueue();
    const payload = this.buildBatchReport(
      batch.length > 0
        ? batch
        : [
            {
              sig: 'MANUAL',
              type: 'MANUAL_REPORT',
              message: '玩家手动上报当前局运行日志与硬件状态快照',
              stack: 'Manual log report submitted from Settings modal.',
              time: this.nowTimeStr(),
              count: 1,
            },
          ],
      batch.length > 0 ? `手动上报（含 ${batch.length} 类积压异常）` : '玩家手动上报本局运行日志'
    );
    return this.sendPayload(payload, true);
  }

  exportLogsText() {
    const payload = this.buildBatchReport(this.pendingErrors, '手动导出日志');
    return payload.full_txt;
  }
}

export const telemetry = new TelemetryService();
