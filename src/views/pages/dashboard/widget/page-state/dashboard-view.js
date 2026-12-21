import {scalar} from './fields.js';

const loads = new WeakMap();

// 复用详情页已有请求。只有本次挂载、对象和请求次序都匹配的响应才能替换画布。
export async function loadDashboard(vm, query) {
  const ticket = {owner: vm.nlPageOwner};
  loads.set(vm, ticket);
  vm.dashboard = null;
  vm.isLoading = true;
  try {
    const response = await query();
    if (loads.get(vm) !== ticket || vm._isDestroyed || ticket.owner !== vm.nlPageOwner) return;
    if (response?.Status === 'OK' && response.Return && String(response.Return.id) === String(vm.id)) {
      vm.dashboard = response.Return;
    }
  } catch {
    // 请求层负责展示业务错误或跳转无权限页。未成功加载的画布不作为空数据分析。
  } finally {
    if (loads.get(vm) === ticket && !vm._isDestroyed) vm.isLoading = false;
  }
}

// 身份仅在浏览器内参与摘要计算，展示标题不作为版本标识。
export function dashboardView(vm, ready = true) {
  const board = vm.dashboard;
  const count = board?.widgetList?.length || 0;
  const available = !!board && loads.get(vm)?.owner === vm.nlPageOwner;
  return {
    mode: 'readonly',
    title: available ? scalar(board.name) : undefined,
    description: available && !count ? vm.$t('page.nodata') : undefined,
    viewMode: 'grid-12',
    loading: vm.isLoading || (available && !ready),
    unavailable: !available,
    chartScope: {objectKey: vm.nlPageOwner, count}
  };
}
