import { applyRuntimeTimezone, getBrowserOffsetMinutes } from './timezoneRuntime.js';
import { getTimezoneRule } from './timezoneRules.js';

const timezoneCookieName = 'neatlogic_timezone';

// 将地区在指定时刻的偏移转换为后端要求的 ±HH:mm。
export function getTimezoneOffset(timezone, value = Date.now()) {
  const date = new Date(value);
  const region = getTimezoneRule(timezone);
  const minutes = timezone ? -region?.utcOffset(date.getTime()) : getBrowserOffsetMinutes(date);
  return formatOffset(Math.round(minutes));
}

// 输出后端使用的分钟精度偏移，超出 ZoneOffset 范围时交给后端兜底。
function formatOffset(minutes) {
  if (!Number.isInteger(minutes) || Math.abs(minutes) > 18 * 60) {
    return '';
  }
  const pad = number => String(number).padStart(2, '0');
  return (minutes < 0 ? '-' : '+') + pad(Math.floor(Math.abs(minutes) / 60)) + ':' + pad(Math.abs(minutes) % 60);
}

// 将后端接受的分钟精度偏移规范化成 ±HH:mm，兼容已存在的原始 Cookie 值。
function normalizeOffset(value) {
  if (typeof value !== 'string') {
    return '';
  }
  const offset = value.trim();
  if (offset === 'Z') {
    return '+00:00';
  }
  const match = /^([+-])(?:(\d{1,2})|(\d{2})([0-5]\d)(?:00)?|(\d{2}):([0-5]\d)(?::00)?)$/.exec(offset);
  if (!match) {
    return '';
  }
  const [, sign, shortHours, basicHours, basicMinutes, hours, minutes] = match;
  const total = Number(shortHours || basicHours || hours) * 60 + Number(basicMinutes || minutes || 0);
  return formatOffset(sign === '-' ? -total : total);
}

// 从一份 Cookie 快照中精确匹配名称。
function getCookieValue(name, cookies) {
  const prefix = name + '=';
  for (const cookie of cookies) {
    const entry = cookie.trimStart();
    if (entry.startsWith(prefix)) {
      return entry.slice(prefix.length);
    }
  }
  return '';
}

// 认证凭证只在内存中用于防止旧请求跨会话写入。
export function getTimezoneCredential(cookies = document.cookie.split(';')) {
  return getCookieValue('neatlogic_authorization', cookies);
}

// 解码历史写入的偏移，保持正号语义。
export function getTimezoneCookie(cookies = document.cookie.split(';')) {
  const value = getCookieValue(timezoneCookieName, cookies);
  if (!value) {
    return '';
  }
  try {
    return normalizeOffset(decodeURIComponent(value));
  } catch (error) {
    // 浏览器中的旧值可能无法解码，忽略该值并进入既有回退流程。
    return '';
  }
}

// 同一租户的设置页和接口请求共用原有会话 Cookie 路径。
export function setTimezoneCookie(value) {
  const offset = normalizeOffset(value);
  if (offset) {
    document.cookie = `${timezoneCookieName}=${encodeURIComponent(offset)}; Path=${HOME}`;
  }
}

// 当前浏览器的城市缓存按租户和账号隔离。
function getTimezoneSelectionKey(userUuid) {
  return `neatlogic_timezone_selection:${JSON.stringify([TENANT, userUuid])}`;
}

// null 城市表示用户主动清空，空记录表示从未保存过设置。
export function getTimezoneSelection(userUuid) {
  if (!userUuid) {
    return null;
  }
  try {
    const selection = JSON.parse(localStorage.getItem(getTimezoneSelectionKey(userUuid)));
    const offset = normalizeOffset(selection?.offset);
    const timezone = selection?.timezone === null ? null : getTimezoneRule(selection?.timezone)?.name;
    return offset && (timezone || timezone === null) ? {timezone, offset} : null;
  } catch (error) {
    // 存储不可用或旧记录损坏时，继续回显请求 Cookie 中的偏移。
    console.error('无法读取时区缓存', error?.name);
    return null;
  }
}

// 缓存服务端选择；历史记录只有偏移时移除失效的城市缓存。
export function setTimezoneSelection(userUuid, selection) {
  if (!userUuid) {
    return false;
  }
  try {
    const key = getTimezoneSelectionKey(userUuid);
    if (selection) {
      localStorage.setItem(key, JSON.stringify(selection));
    } else {
      localStorage.removeItem(key);
    }
    return true;
  } catch (error) {
    // 缓存不可用不影响已保存的账号偏好，设置页仍可使用服务端返回的城市。
    console.error('无法更新时区缓存', error?.name);
    return false;
  }
}

// 读取已确认账号的时区偏好，使用调用方的 HTTP 实例，避免反向依赖请求拦截器。
export async function loadAccountTimezone(uuid, client) {
  const res = await client.post('/api/rest/user/data/get', {type: 'timezone'}, {
    // 此查询不能等待自身完成初始化。
    skipTimezoneCookie: true,
    timeout: 3000,
    headers: {unConsole: 1}
  });
  // 成功但没有记录时使用浏览器时区，异常响应或账号不匹配时沿用本地偏好。
  if (res?.Status !== 'OK') return;
  const setting = res.Return;
  if (setting == null) return {timezone: null};
  if (setting.userUuid === uuid) return setting.data;
}

// 将账号偏好转换为当前浏览器的选择；旧版只有固定偏移时不猜测城市。
function parseAccountTimezone(data) {
  const value = typeof data === 'string' ? data : data?.timezone;
  if (value === null || value === '') {
    return {timezone: null};
  }
  const city = getTimezoneRule(value)?.name;
  if (city) {
    return {timezone: city};
  }
  const offset = normalizeOffset(value) || normalizeOffset(data?.offset);
  return offset ? {offset} : null;
}

// 运行模式用地区标识区分，旧配置中的固定偏移继续保留。
function selectionTimezone(selection) {
  if (!selection || selection.timezone === null) return '';
  return selection.timezone || selection.offset;
}

// Cookie 保持既有格式，地区和浏览器模式都使用当前时刻的偏移。
function selectionOffset(selection) {
  return selection && selection.timezone === undefined ? selection.offset : getTimezoneOffset(selection?.timezone);
}

// 在认证完成后接管时区，普通请求只在 Cookie 缺失时重用同一补齐流程。
export function createTimezoneInitializer(loadSavedTimezone = loadAccountTimezone, hooks = {}) {
  let activeAccount;
  let appliedTimezone;
  let reloading = false;

  // 已挂载页面可能缓存本地日期及格式器。借助页面重载统一重新初始化。
  function reloadTimezonePage() {
    if (!reloading && hooks.reload) {
      reloading = true;
      hooks.reload();
    }
  }

  // 其他标签页或同源业务子页保存时区后，共享的 Cookie 和偏好可能先于本页变化。
  function timezonePageIsStale(cookies = document.cookie.split(';')) {
    if (reloading) return true;
    const account = activeAccount;
    if (!hooks.activate || !account?.ready || getTimezoneCredential(cookies) !== account.credential) return false;
    const currentOffset = getTimezoneCookie(cookies);
    const cached = getTimezoneSelection(account.uuid);
    const cookieChanged = Boolean(currentOffset && currentOffset !== account.requestOffset);
    // 兼容存储写入失败。只有检测到与本页实际记录不同的偏好时才刷新。
    const selectionChanged = cached && !account.runtimeUnavailable && !account.cacheWriteFailed && selectionTimezone(cached) !== appliedTimezone;
    const expectedOffset = selectionOffset(account.runtimeUnavailable ? null : account.selection);
    if (!selectionChanged && (!cookieChanged || account.runtimeUnavailable || currentOffset === expectedOffset)) {
      // 各标签页可独立遇到夏令时切换，同一地区更新当前偏移时无需重载。
      if (currentOffset && expectedOffset && currentOffset !== expectedOffset) setTimezoneCookie(expectedOffset);
      account.requestOffset = expectedOffset;
      return false;
    }
    reloadTimezonePage();
    return reloading;
  }

  // 同步账号缓存与实际偏移。远端查询期间其他标签页刚写入的 Cookie 优先保留。
  function applySelection(account, selection, cached, currentOffset, previousOffset) {
    const preferredOffset = selectionOffset(selection);
    const offset = account.runtimeUnavailable ? getTimezoneOffset() : preferredOffset;
    account.selection = selection?.timezone !== undefined ? {timezone: selection.timezone, offset: preferredOffset} : selection;
    if (selection?.timezone !== undefined && preferredOffset &&
      (cached?.timezone !== selection.timezone || cached?.offset !== preferredOffset)) {
      account.cacheWriteFailed = !setTimezoneSelection(account.uuid, account.selection);
    } else if (selection && selection.timezone === undefined && cached) {
      account.cacheWriteFailed = !setTimezoneSelection(account.uuid, null);
    }
    if (!currentOffset || currentOffset === previousOffset) {
      if (offset && offset !== currentOffset) {
        setTimezoneCookie(offset);
      } else if (!offset && currentOffset) {
        // 全部来源不可用时移除旧偏移，由后端沿用租户默认时区。
        document.cookie = `${timezoneCookieName}=; Path=${HOME}; Max-Age=0`;
      }
    }
    return selection?.timezone !== undefined ? account.selection : null;
  }

  // 账号确认后读取一次服务端偏好，供业务请求和设置页共用。
  function loadInitialSelection(account, client) {
    const uuid = account.uuid;
    const local = getTimezoneSelection(uuid);
    const previousOffset = getTimezoneCookie();
    account.pending = (async() => {
      let remote;
      try {
        remote = parseAccountTimezone(await loadSavedTimezone(uuid, client));
      } catch (error) {
        // 偏好读取失败时使用当前账号的缓存，不影响登录或后续业务请求。
        console.error('读取账号时区失败', error?.name);
      }
      const cookies = document.cookie.split(';');
      if (activeAccount !== account || getTimezoneCredential(cookies) !== account.credential) return;
      const latest = getTimezoneSelection(uuid);
      // 查询期间另一标签页刚保存的城市优先于迟到的读响应，包括同一偏移的不同城市。
      const changed = latest && selectionTimezone(latest) !== selectionTimezone(local);
      const selection = changed ? latest : remote || latest || account.selection;
      const currentOffset = getTimezoneCookie(cookies);
      const desiredTimezone = selectionTimezone(selection);
      if (hooks.activate && appliedTimezone !== undefined && desiredTimezone !== appliedTimezone) {
        reloadTimezonePage();
        if (reloading) return;
      }
      if (hooks.activate && !hooks.activate(desiredTimezone)) {
        // 接管失败时发送浏览器偏移，使旧浏览器的页面时间与后端保持一致。
        account.runtimeUnavailable = true;
      }
      appliedTimezone = account.runtimeUnavailable ? '' : desiredTimezone;
      const result = applySelection(account, selection, latest, currentOffset, previousOffset);
      if (account.runtimeUnavailable) setTimezoneCookie(getTimezoneOffset());
      // 记录本页采用的偏移。并发更新留下的不同 Cookie 会由请求检查识别。
      account.requestOffset = selectionOffset(account.runtimeUnavailable ? null : selection);
      account.ready = true;
      return result;
    })().finally(() => {
      account.pending = undefined;
    });
    return account.pending;
  }

  // 日常请求只修复无效或缺失的偏移，已有查询时共用其结果。
  function ensureRequestTimezone() {
    const account = activeAccount;
    if (!account) {
      return;
    }
    const cookies = document.cookie.split(';');
    if (getTimezoneCredential(cookies) !== account.credential) {
      return;
    }
    if (getTimezoneCookie(cookies)) return;
    if (account.pending) {
      return account.pending;
    }
    // 普通请求仅从本账号已取得的偏好或浏览器补齐，不发起偏好查询。
    const cached = getTimezoneSelection(account.uuid);
    const selection = hooks.activate ? account.selection : account.cacheWriteFailed ? account.selection : cached || account.selection;
    const restored = applySelection(account, selection, cached, '', '');
    account.requestOffset = getTimezoneCookie();
    return restored;
  }

  // 只有公共当前用户接口成功确认的账号才能接管时区，初始化状态随页面结束。
  function initializeAccountTimezone(user, requestCredential, client) {
    if (!user?.uuid) {
      return;
    }
    const cookies = document.cookie.split(';');
    const credential = getTimezoneCredential(cookies);
    if (requestCredential && requestCredential !== credential) {
      return;
    }
    if (activeAccount?.uuid === user.uuid && activeAccount.credential === credential) {
      return activeAccount.pending;
    }
    activeAccount = {uuid: user.uuid, credential};
    return loadInitialSelection(activeAccount, client);
  }

  // 一次读取当前账号的回显数据，存储不可用时复用页面内的初始化结果。
  function getAccountTimezoneState(uuid) {
    if (!activeAccount || activeAccount.uuid !== uuid || getTimezoneCredential() !== activeAccount.credential) {
      return {selection: null, runtimeUnavailable: false};
    }
    // 写入失败时本地可能仍保留旧城市，应以本次确认的账号偏好为准。
    const selection = activeAccount.cacheWriteFailed ? activeAccount.selection : getTimezoneSelection(uuid) || activeAccount.selection;
    return {
      selection: selection?.timezone !== undefined ? selection : null,
      runtimeUnavailable: Boolean(activeAccount.runtimeUnavailable)
    };
  }

  // 保存成功后同步账号缓存和 Cookie，保证重开面板和普通请求看到同一选择。
  function applySavedTimezone(uuid, timezone) {
    if (!activeAccount || activeAccount.uuid !== uuid || getTimezoneCredential() !== activeAccount.credential) return;
    const currentOffset = getTimezoneCookie();
    const result = applySelection(activeAccount, {timezone}, getTimezoneSelection(uuid), currentOffset, currentOffset);
    if (hooks.activate && (timezone || '') !== appliedTimezone) reloadTimezonePage();
    activeAccount.requestOffset = getTimezoneCookie();
    return result;
  }

  return {initializeAccountTimezone, ensureRequestTimezone, getAccountTimezoneState, applySavedTimezone, timezonePageIsStale};
}

// 页面内的账号初始化、设置页和请求拦截器共用同一账号状态。
const timezoneManager = createTimezoneInitializer(loadAccountTimezone, {
  activate: applyRuntimeTimezone,
  reload: () => window.location.reload()
});
export const {initializeAccountTimezone, ensureRequestTimezone, getAccountTimezoneState, applySavedTimezone, timezonePageIsStale} = timezoneManager;

if (typeof window !== 'undefined') {
  window.addEventListener('focus', () => timezonePageIsStale());
  window.addEventListener('pageshow', event => {
    if (event.persisted) timezonePageIsStale();
  });
  window.addEventListener('storage', event => {
    if (event.key?.startsWith('neatlogic_timezone_selection:')) timezonePageIsStale();
  });
}

