// 只记录现有查询及最后一次交付的来源，不缓存另一份响应数据，也不加入 Vue 响应链。
const requests = new WeakMap();
const metadata = new WeakMap();

// 数据源设置面板已加载的名称只供当前组件使用。切换数据源后旧请求不能替换新名称。
export function rememberFields(widget, id, source) {
  if (widget.datasourceId !== id || !source) return;
  if (!Array.isArray(source.fieldList)) return;
  const fields = new Map(source.fieldList.map(({id, label, name, type}) => [String(id), {label, name, type}]));
  metadata.set(widget, {id, label: source.label, fields});
}

// 未打开过设置面板时只使用与当前结果匹配的列名，不按标识查询。
export function sourceInfo(widget) {
  const info = metadata.get(widget);
  return info && info.id === widget.datasourceId ? info : null;
}

// 快照只比较影响取值的输入，移动、改标题和换色不改变数据来源。
function input(vm) {
  const {dataType, datasourceId, fields, conditionList, sortList, limit} = vm.widget;
  try {
    return JSON.stringify([dataType, datasourceId, fields, conditionList, sortList, limit || 0, vm.presetData]);
  } catch {
    // 配置无法安全比较时，不影响业务查询，也不开放结果。
    return null;
  }
}

// 每次读取创建独立票据，连同请求发出时的参数一起固定，覆盖 A → B → A 的情况。
export function beginData(vm, source) {
  // 预览页和其他复用图表的页面没有画布顺序声明，不记录查询输入。
  if (!Number.isInteger(vm.$parent?.pageState?.order)) return;
  const ticket = {source, input: input(vm), status: 'loading'};
  requests.set(vm, ticket);
  return ticket;
}

// 在原有结果落地后标记实际展示的数据。晚到的旧响应即使更新了画面也不能通过校验。
export function finishData(vm, ticket, status = 'ready') {
  const current = requests.get(vm);
  if (!current) return;
  if (ticket !== current) {
    if (status === 'ready') current.status = 'refreshing';
    return;
  }
  current.status = status;
  current.data = vm.data;
  current.table = vm.tableData;
}

// 无来源、配置漂移及正在刷新的组件都不开放明细。
export function dataState(vm) {
  const current = requests.get(vm);
  if (!current) return 'unconfigured';
  if (current.input === null) return 'unavailable';
  if (current.input !== input(vm)) return 'refreshing';
  if (current.source === 'sample') return 'sample';
  if (current.status !== 'ready') return current.status;
  if (current.data !== vm.data || current.table !== vm.tableData) return 'unavailable';
  return vm.data.length ? 'ready' : 'empty';
}
