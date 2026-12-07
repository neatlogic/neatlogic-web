import { getTimezoneRule } from './timezoneRules.js';

// 本地日期字段按当前时区读取，Date 对象始终保存真实时间戳。
const NativeDate = Date;
const NativeFormatter = globalThis.Intl?.DateTimeFormat;
const parseNative = NativeDate.parse;
const minute = 60000;
let restoreRuntime;
let nativeOffset;
let activeTimezone;

// 在接管期间仍能读到浏览器的地区及指定时刻的原始偏移。
export function getBrowserTimezone() {
  try {
    return NativeFormatter ? new NativeFormatter().resolvedOptions().timeZone || '' : '';
  } catch (error) {
    console.error('无法读取浏览器时区标识', error?.name);
    return '';
  }
}

// 浏览器模式始终调用未被代理的偏移方法。
export function getBrowserOffsetMinutes(date) {
  return -(nativeOffset || NativeDate.prototype.getTimezoneOffset).call(date);
}

// 兼容当前业务返回和控件产生的日期字符串。带时区的输入交由原生解析。
function parseLocalTime(value) {
  if (typeof value !== 'string') return parseNative(value);
  const text = value.trim();
  const match = /^(\d{4}|[+-]\d{6})([-/])(\d{1,2})\2(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/.exec(text);
  if (match && (match[5] || !/^(?:\d{4}|[+-]\d{6})-\d{2}-\d{2}$/.test(text))) {
    const [, year, , month, day, hour = '0', minutes = '00', seconds = '00', fraction = ''] = match;
    const iso = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0') +
      'T' + hour.padStart(2, '0') + ':' + minutes + ':' + seconds + '.' + fraction.slice(0, 3).padEnd(3, '0') + 'Z';
    return activeTimezone.toTimestamp(parseNative(iso));
  }
  if (/^[A-Za-z]{3,9} \d{1,2}, \d{4} \d{1,2}:\d\d(?::\d\d)?$/.test(text)) {
    return activeTimezone.toTimestamp(parseNative(text + ' GMT'));
  }
  return parseNative(value);
}

// 保留构造器的标准单值转换顺序，跨窗口的 Date 也按原毫秒值复制。
function toDateArgument(value) {
  if (Object(value) !== value) return value;
  try {
    return NativeDate.prototype.getTime.call(value);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
  }
  const convert = value[Symbol.toPrimitive];
  if (convert != null) {
    const primitive = Reflect.apply(convert, value, ['default']);
    if (Object(primitive) === primitive) throw new TypeError('Cannot convert object to primitive value');
    return primitive;
  }
  for (const key of ['valueOf', 'toString']) {
    if (typeof value[key] === 'function') {
      const primitive = value[key]();
      if (Object(primitive) !== primitive) return primitive;
    }
  }
  throw new TypeError('Cannot convert object to primitive value');
}

// 本地读写在偏移后的 UTC 日期上完成，绝对时间及 UTC 系列方法保持原生实现。
function installDate(replace) {
  const proto = NativeDate.prototype;
  const localKeys = ['FullYear', 'Month', 'Date', 'Day', 'Hours', 'Minutes', 'Seconds', 'Milliseconds'];
  const shifted = date => {
    const timestamp = proto.getTime.call(date);
    return new NativeDate(timestamp + activeTimezone.offsetAt(timestamp) * minute);
  };
  for (const key of localKeys) {
    replace(proto, 'get' + key, {value() { return shifted(this)['getUTC' + key](); }});
    if (key !== 'Day') {
      replace(proto, 'set' + key, {value(...args) {
        return proto.setTime.call(this, activeTimezone.toTimestamp(shifted(this)['setUTC' + key](...args)));
      }});
    }
  }
  replace(proto, 'getYear', {value() { return this.getFullYear() - 1900; }});
  replace(proto, 'setYear', {value(year) {
    const number = +year;
    const integer = Math.trunc(number);
    return this.setFullYear(integer >= 0 && integer <= 99 ? integer + 1900 : number);
  }});
  replace(proto, 'getTimezoneOffset', {value() {
    const offset = activeTimezone.offsetAt(proto.getTime.call(this));
    return offset === 0 ? 0 : -offset;
  }});
  replace(proto, 'toDateString', {value() {
    const date = shifted(this);
    if (Number.isNaN(date.getTime())) return 'Invalid Date';
    const [weekday, day, month, year] = date.toUTCString().split(' ');
    return [weekday.slice(0, 3), month, day, year].join(' ');
  }});
  replace(proto, 'toTimeString', {value() {
    const date = shifted(this);
    if (Number.isNaN(date.getTime())) return 'Invalid Date';
    const offset = activeTimezone.offsetAt(proto.getTime.call(this));
    return date.toISOString().split('T')[1].slice(0, 8) + ' GMT' + offsetLabel(offset).replace(':', '');
  }});
  replace(proto, 'toString', {value() {
    return Number.isNaN(proto.getTime.call(this)) ? 'Invalid Date' : proto.toDateString.call(this) + ' ' + proto.toTimeString.call(this);
  }});
  const Constructor = new Proxy(NativeDate, {
    construct(target, args, newTarget) {
      if (args.length > 1) {
        args = [activeTimezone.toTimestamp(target.UTC(...args))];
      } else if (args.length === 1) {
        const value = toDateArgument(args[0]);
        args = [typeof value === 'string' ? parseLocalTime(value) : value];
      }
      return Reflect.construct(target, args, newTarget);
    },
    apply(Target) {
      return proto.toString.call(new Target());
    }
  });
  replace(NativeDate, 'parse', {value(value) { return parseLocalTime(`${value}`); }});
  replace(proto, 'constructor', {value: Constructor});
  replace(globalThis, 'Date', {value: Constructor});
}

// 统一输出分钟精度的数字时区，供 Date 字符串和 Intl 标识复用。
function offsetLabel(value) {
  const amount = Math.round(Math.abs(value));
  return (value < 0 ? '-' : '+') + String(Math.floor(amount / 60)).padStart(2, '0') + ':' + String(amount % 60).padStart(2, '0');
}

// 固定偏移没有夏令时，旧账号设置和显式数字时区共用该规则。
function fixedTimezone(minutes) {
  return {
    name: offsetLabel(minutes),
    offsetAt: timestamp => Number.isNaN(timestamp) ? NaN : minutes || 0,
    toTimestamp: local => local - minutes * minute
  };
}

// 地区规则按目标时间戳取偏移。重复时刻取较早值，跳过的时刻顺延一个缺口。
function regionTimezone(rule) {
  return {
    name: rule.name,
    offsetAt: timestamp => Number.isNaN(timestamp) ? NaN : -rule.utcOffset(timestamp),
    toTimestamp: local => local + rule.parse(local) * minute
  };
}

// 显式地区及 UTC 保留原语义，数字偏移由代理处理以兼容旧浏览器。
function formatterTimezone(options) {
  if (options === null) return null;
  const timezone = options?.timeZone;
  if (timezone === undefined) return activeTimezone;
  const match = /^([+-])(\d{2})(?::?(\d{2}))?$/.exec(timezone);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3] || 0);
  if (hours > 23 || minutes > 59) throw new RangeError('Invalid time zone');
  return fixedTimezone((match[1] === '-' ? -1 : 1) * (hours * 60 + minutes));
}

// 默认格式器用同一套地区规则换算，保留显式时区格式器的原生行为。
function installIntl(replace) {
  const proto = NativeFormatter.prototype;
  const nativeFormat = Object.getOwnPropertyDescriptor(proto, 'format').get;
  const formatters = new WeakMap();
  const formatterMethods = ['formatToParts', 'formatRange', 'formatRangeToParts', 'resolvedOptions'];
  const original = Object.fromEntries(formatterMethods.map(key => [key, proto[key]]));
  const formattedNames = (parts, label) => parts.map(part => part.type === 'timeZoneName' ? {...part, value: 'GMT' + label} : part);
  const joinParts = parts => parts.map(part => part.value).join('');
  const utcOptions = options => Object.create(Object(options), {timeZone: {value: 'UTC'}});
  const shift = (timestamp, timezone) => timestamp + timezone.offsetAt(timestamp) * minute;
  const currentOrValue = value => value === undefined ? NativeDate.now() : value;

  for (const key of formatterMethods) {
    if (typeof original[key] !== 'function') continue;
    replace(proto, key, {value(...args) {
      const formatter = formatters.get(this);
      return formatter ? formatter[key](...args) : Reflect.apply(original[key], this, args);
    }});
  }
  replace(proto, 'format', {get() { return formatters.get(this)?.format || nativeFormat.call(this); }});

  // 保留原生 Intl 实例，格式化时按传入的时刻换算。
  function constructFormatter(target, args, newTarget) {
    const [locales, options] = args;
    const timezone = formatterTimezone(options);
    if (!timezone) return Reflect.construct(target, args, newTarget);
    const instance = Reflect.construct(target, [locales, utcOptions(options)], newTarget);
    const format = nativeFormat.call(instance);
    const names = options?.timeZoneName !== undefined || ['full', 'long'].includes(options?.timeStyle);
    const formatToParts = value => {
      const timestamp = +currentOrValue(value);
      return formattedNames(original.formatToParts.call(instance, shift(timestamp, timezone)), offsetLabel(timezone.offsetAt(timestamp)));
    };
    const adapter = {
      formatToParts,
      format: names && original.formatToParts
        ? value => joinParts(formatToParts(value))
        : value => format(shift(+currentOrValue(value), timezone)),
      resolvedOptions: () => ({...original.resolvedOptions.call(instance), timeZone: timezone.name})
    };
    // 跨夏令时切换时分别处理端点，避免回拨后本地时间倒序或被折叠成同一个时刻。
    if (original.formatRangeToParts) {
      adapter.formatRangeToParts = (start, end) => {
        if (start === undefined || end === undefined) return original.formatRangeToParts.call(instance, start, end);
        const first = +start;
        const last = +end;
        if (first > last) throw new RangeError('Invalid time value');
        const offset = timezone.offsetAt(first);
        if (Number.isFinite(first) && Number.isFinite(last) && offset !== timezone.offsetAt(last)) {
          return [
            ...formatToParts(first).map(part => ({...part, source: 'startRange'})),
            {type: 'literal', value: ' – ', source: 'shared'},
            ...formatToParts(last).map(part => ({...part, source: 'endRange'}))
          ];
        }
        return formattedNames(original.formatRangeToParts.call(instance, shift(first, timezone), shift(last, timezone)), offsetLabel(offset));
      };
    }
    adapter.formatRange = adapter.formatRangeToParts
      ? (start, end) => joinParts(adapter.formatRangeToParts(start, end))
      : (start, end) => original.formatRange.call(instance, start === undefined ? start : shift(+start, timezone), end === undefined ? end : shift(+end, timezone));
    formatters.set(instance, adapter);
    return instance;
  }

  const Formatter = new Proxy(NativeFormatter, {
    construct: constructFormatter,
    apply(target, receiver, args) { return constructFormatter(target, args, target); }
  });
  replace(proto, 'constructor', {value: Formatter});
  replace(Intl, 'DateTimeFormat', {value: Formatter});
  const time = {hour: 'numeric', minute: 'numeric', second: 'numeric'};
  const date = {year: 'numeric', month: 'numeric', day: 'numeric'};
  for (const [method, defaults] of Object.entries({toLocaleString: {...date, ...time}, toLocaleDateString: date, toLocaleTimeString: time})) {
    const nativeMethod = NativeDate.prototype[method];
    replace(NativeDate.prototype, method, {value(locales, options) {
      const timezone = formatterTimezone(options);
      if (!timezone) return nativeMethod.call(this, locales, options);
      const timestamp = NativeDate.prototype.getTime.call(this);
      const utcText = nativeMethod.call(new NativeDate(shift(timestamp, timezone)), locales, utcOptions(options));
      if (!Number.isFinite(timestamp) || (options?.timeZoneName === undefined && !['full', 'long'].includes(options?.timeStyle))) return utcText;
      const fields = Object.create(Object(options));
      if (![...Object.keys(date), ...Object.keys(time), 'weekday', 'era', 'dayPeriod', 'fractionalSecondDigits', 'dateStyle', 'timeStyle'].some(key => fields[key] !== undefined)) {
        Object.assign(fields, defaults);
      }
      return new Formatter(locales, fields).format(timestamp);
    }});
  }
}

// 跟随浏览器时还原原生方法。地区或固定偏移启用失败时整体还原。
export function applyRuntimeTimezone(timezone) {
  if (!timezone) {
    restoreRuntime?.();
    return true;
  }
  if (!NativeFormatter || typeof Proxy !== 'function' || typeof Reflect === 'undefined' || typeof Reflect.construct !== 'function') return false;
  const match = /^([+-])(\d{2}):([0-5]\d)$/.exec(timezone);
  if (match) {
    const minutes = Number(match[2]) * 60 + Number(match[3]);
    if (minutes > 18 * 60) return false;
    activeTimezone = fixedTimezone(match[1] === '-' ? -minutes : minutes);
  } else {
    const rule = getTimezoneRule(timezone);
    if (!rule) return false;
    activeTimezone = regionTimezone(rule);
  }
  if (restoreRuntime) return true;
  const restore = [];
  const replace = (target, key, fields) => {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, {...descriptor, ...fields});
    restore.push(() => Object.defineProperty(target, key, descriptor));
  };
  nativeOffset = NativeDate.prototype.getTimezoneOffset;
  restoreRuntime = () => {
    for (const undo of restore.reverse()) undo();
    activeTimezone = undefined;
    nativeOffset = null;
    restoreRuntime = null;
  };
  try {
    installDate(replace);
    installIntl(replace);
    return true;
  } catch (error) {
    restoreRuntime();
    console.error('无法启用账号时区', error?.name);
    return false;
  }
}
