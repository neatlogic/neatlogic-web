// 名称和表头都要检查，显式列配置也不能绕过凭证限制。
const secret = /password|passwd|passcode|pwd|secret|token|credential|api[_-]?key|private[_-]?key|uuid|密码|密钥|令牌|口令/i;
const restricted = /^(attr_|ext_)|content|payload|body|script|json|xml|sql|(?:^|[_-])log|message|detail|error|config|address|phone|mobile|email|e-mail|身份证|电话|邮箱|内容|报文|脚本|日志|扩展属性|地址|异常信息/i;
const ordinary = /^(?:keyword|name|label|title|type|category|kind|adapt[eo]r|source|level|priority|severity|status|state|result|stage|phase|count|number|total|amount|size|duration|progress|time|date|enabled|active|isActive|isEnabled|isClose|isClosed|(?:create|update|start|finish|end|close|last|first)(?:Time|Date)|(?:type|source|status|state|category|level|priority|severity)(?:Name|Text|Label))$/i;

// 未声明的列仅自动读取常用标量语义，未知业务字段保留给显式授权。
export function readableColumn(key, label, type, rule, automatic) {
  if (!key || secret.test(key + ' ' + label) || type === 'html') return false;
  if (!automatic) return rule === true || (Array.isArray(rule) && rule.length > 0);
  return !restricted.test(key + ' ' + label) && (ordinary.test(key) || ['time', 'startEndTime', 'boolean'].includes(type));
}

// 结构化报文和明显的凭证不能借普通展示列发出。
export function displayText(value) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (/^[{[]|^<\w|\bBearer\s+|-----BEGIN |\b(?:token|password|secret|api[_-]?key)\b["']?\s*[:=]/i.test(text)) return '';
  return text;
}

// 卡片、声明式文本和搜索词统一排除明显的凭证、结构化报文和联系方式。
export function safeDisplayText(value) {
  const text = displayText(value);
  if (/密码|密钥|令牌|口令|\b(?:password|passwd|token|secret|credential|api[_-]?key)\b|\S+@\S+\.\S+|\b1\d{10}\b|[\[{]\s*["']/i.test(text)) return '';
  return text;
}

// 显式禁止读取的祖先同时约束内部的展示组件，包含直接调用子组件入口的场景。
export function canReadDisplay(vm) {
  if (process.env.NODE_ENV !== 'development' || vm.$el.closest('[data-page-ignore],[aria-hidden="true"]')) return false;
  for (let parent = vm; parent; parent = parent.$parent) {
    const policy = parent.pageState;
    if (policy?.ignore || policy?.sensitive || policy?.loading || policy?.readable === false || policy?.includeValue === false) return false;
  }
  return true;
}
