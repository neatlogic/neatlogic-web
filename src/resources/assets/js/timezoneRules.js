import moment from 'moment-timezone';

// 使用依赖随附的完整 IANA 数据，保留可查询历史日期的时区规则。
export const timezoneNames = Object.freeze(moment.tz.names());

// 通过与偏移计算相同的数据校验地区及历史别名。
export function getTimezoneRule(timezone) {
  if (typeof timezone !== 'string' || !timezone || /^[+-]/.test(timezone)) return null;
  const rule = moment.tz.zone(timezone);
  return rule?.name.toLowerCase() === timezone.toLowerCase() ? rule : null;
}
