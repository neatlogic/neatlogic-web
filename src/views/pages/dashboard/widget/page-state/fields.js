import {safeDisplayText} from '@/resources/page-state/display-policy.js';
import {sensitive} from '@/resources/page-state/visible-text.js';
import {sourceInfo} from './data-source.js';

// 只允许展示标量，不序列化对象、模板、凭证或内部唯一标识。
export function scalar(value) {
  if (typeof value === 'boolean') return value;
  if (Number.isFinite(value)) return /^1\d{10}$/.test(String(value)) ? null : value;
  if (typeof value !== 'string' || /^(?:[\da-f]{32}|[\da-f-]{36})$/i.test(value)) return null;
  const text = safeDisplayText(value);
  return text && !sensitive.test(text) && Array.from(text).length <= 500 ? text : null;
}

// 数据仓库的真实列名和显示名均须安全，不能只校验 field_ 前缀。
export function safeField(field) {
  if (!field || field.pageState?.ignore || field.pageState?.sensitive || field.pageState?.readable === false || field.pageState?.includeValue === false || field.type === 'html') return false;
  const label = field.title || field.label;
  if (/^field_\d+$/i.test(label) || field.hidden || field.isHidden || field.visible === false) return false;
  const names = [field.name, label].join(' ');
  if ([field.name, label].some(key => /(?:^|[_-])id$|Id$|ID$|标识符$/.test(key))) return false;
  return !!scalar(label) && !sensitive.test(names) && !/邮箱|手机|电话|身份证|地址|脚本|报文|email|phone|mobile|address|payload|script|sql|json|xml|content|body/i.test(names);
}

// 查询结果的表头与设置面板的已加载字段都可以提供业务文案。
function column(widget, headers, id) {
  if (id == null) return;
  return headers.find(head => head.key === 'field_' + id) || sourceInfo(widget)?.fields.get(String(id));
}

// 只读取明确可解释的筛选值，用户、枚举等远程选择器不回传内部标识。
function filterText(condition, name) {
  const value = condition.value;
  if (condition.inputType === 'timeselect' && value) {
    if (/^\d+$/.test(value.timeRange) && /^(minute|hour|day|week|month|year)$/.test(value.timeUnit)) {
      return [name, 'last', value.timeRange, value.timeUnit].filter(Boolean).join(' ');
    }
    if ([value.startTime, value.endTime].every(time => /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(time))) {
      return [name, value.startTime, '–', value.endTime].filter(Boolean).join(' ');
    }
    return;
  }
  if (!name) return;
  if (condition.inputType === 'text' && scalar(value) != null) return name + ' = ' + scalar(value);
  return name;
}

// 展示页只接受业务代码声明的唯一绑定和已授权展示值。绝不从保存的条件或预设参数中推导授权。
function authorizedFilter(policy, condition, conditions) {
  if (condition.id == null || conditions.filter(item => item.id === condition.id).length !== 1) return;
  const rules = Object.values(policy?.filters || {}).filter(rule => rule?.fieldId === condition.id);
  if (rules.length !== 1) return;
  const rule = rules[0];
  if (rule.readable !== true || rule.displayOnly !== true || typeof rule.label !== 'string' || !safeField(rule)) return;
  // 显示名不能退化为选项主键、身份引用或带参数的链接。
  if (typeof rule.displayValue !== 'string') return;
  const text = scalar(rule.displayValue.trim());
  if (!text || /^\d+$|(?:user|team|role|group)#|:\/\//i.test(text)) return;
  return scalar(rule.label + ' = ' + text);
}

// 配置与数据分开投影。刷新时只用当前配置的元数据，不借用旧响应的表头。
export function describeFields(widget, definition, headers, editing, policy) {
  const config = {};
  const info = sourceInfo(widget);
  if (editing && info && scalar(info.label)) config.sourceLabel = scalar(info.label);
  const fields = (definition.fields || []).map(role => {
    const mapping = widget.fields?.find(item => item.name === role.name);
    const head = column(widget, headers, mapping?.datasourceField);
    const axis = widget.config?.[role.name.replace(/Field$/, 'Axis')]?.title?.text;
    const allowed = mapping?.pageState?.includeValue !== false && !mapping?.pageState?.sensitive && !mapping?.pageState?.ignore && mapping?.pageState?.readable !== false && (!head || safeField(head));
    const label = [role.label, axis, head?.title || head?.label].filter(text => text && !/^field_\d+$/i.test(text)).join(' · ');
    return {key: role.name, label: allowed && scalar(label), allowed: allowed && (!mapping?.datasourceField || !!head)};
  });
  config.fields = fields.filter(field => field.label).map(field => field.label);
  // 静态组件不使用查询条件，切换来源后不能把旧配置解释成当前范围。
  if (widget.dataType !== 'dynamic') {
    if (!config.fields.length) delete config.fields;
    return {fields, config};
  }
  config.filters = (widget.conditionList || []).map(condition => {
    const field = column(widget, headers, condition.id);
    if (condition.pageState?.ignore || condition.pageState?.sensitive || condition.pageState?.readable === false ||
      condition.pageState?.includeValue === false || (field && !safeField(field))) return;
    if (!editing) {
      if (condition.inputType !== 'timeselect') return authorizedFilter(policy, condition, widget.conditionList);
      if (!field || !condition.value) return;
    }
    return scalar(filterText(condition, field?.title || field?.label));
  }).filter(Boolean);
  config.sort = (widget.sortList || []).map(sort => {
    const field = column(widget, headers, sort.fieldId);
    if (safeField(field) && ['ASC', 'DESC'].includes(sort.type)) return scalar((field.title || field.label) + ' ' + sort.type);
  }).filter(Boolean);
  for (const key of ['fields', 'filters', 'sort']) {
    if (!config[key].length) delete config[key];
  }
  if (Number.isInteger(widget.limit) && widget.limit >= 0) config.limit = widget.limit;
  if (Number.isInteger(widget.dataInterval) && widget.dataInterval >= 0) config.interval = widget.dataInterval;
  return {fields, config};
}
