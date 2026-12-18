import {isVisible} from './state-filter.js';

export const sensitive = /password|passwd|passcode|pwd|secret|token|credential|api[_-]?key|private[_-]?key|uuid|密码|密钥|令牌|口令/i;
const ignored = 'button,input,select,textarea,table,canvas,iframe,script,style,template,svg,[hidden],[aria-hidden="true"],[role="button"],[role="menu"],[role="tooltip"],[role="dialog"],[data-page-ignore],.ivu-tooltip-popper,.ivu-poptip-popper,.ivu-select-dropdown,.ivu-dropdown-menu,.tsmodal-wrap,.tstable-action,.form-li,.m-userCardInfo,.tscard-ul';

// 只读取实际渲染的文字。聚合列按明确标注的子项过滤，不回退到整列正文。
export function visibleText(el, ctx, allowed, inside = !allowed) {
  if (el.matches(ignored) || !isVisible(el, ctx.visibility) || window.getComputedStyle(el).opacity === '0') return '';
  const key = el.getAttribute('data-page-field');
  if (key != null) {
    if (!allowed?.includes(key) || sensitive.test(key)) return '';
    inside = true;
  }
  const parts = [];
  for (const child of el.childNodes) {
    if (child.nodeType === 1) parts.push(visibleText(child, ctx, allowed, inside));
    else if (inside && child.nodeType === 3) parts.push(child.nodeValue);
  }
  return parts.filter(Boolean).join(' ');
}
