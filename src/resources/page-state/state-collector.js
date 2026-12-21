import {projectCharts} from './chart-state.js';
import {projectGraphs} from './graph-state.js';
import {readonlyPage} from './readonly-page.js';
import { completeState, isVisible, stateText } from './state-filter.js';

// 通过 $createDialog 创建的独立根实例不在路由树内，只在显示期间保存引用。
const regionProjectors = [projectGraphs, projectCharts];
const standaloneDialogs = new Set();
const openDialogs = new Set();
const layerListeners = new Set();

// 弹窗切换后只检查层级，不重复采集表单。移除后重新显示会生成新的层元素。
export function trackDialog(vm, visible) {
  if (visible) {
    openDialogs.add(vm);
    if (!vm.$parent) standaloneDialogs.add(vm);
  } else {
    openDialogs.delete(vm);
    standaloneDialogs.delete(vm);
  }
  if (layerListeners.size) vm.$nextTick(() => layerListeners.forEach(listener => listener()));
}

// 仅在页面工具使用期间监听，调用方在销毁时退订。
export function onLayerChange(listener) {
  layerListeners.add(listener);
  return () => layerListeners.delete(listener);
}

// 使用与快照相同的排序规则，返回本地标识，避免将实例或 DOM 送给模型。
export function activeLayer() {
  const layers = [];
  const visibility = new WeakMap();
  openDialogs.forEach(vm => {
    if (vm._inactive || !vm.isShow || vm.pageState?.ignore || !isVisible(vm.$el, visibility)) return;
    const el = vm.nlPageGetStateLayerElement();
    if (isVisible(el, visibility)) layers.push({el, z: Number(window.getComputedStyle(el).zIndex) || 0, title: vm.hasHeader ? stateText(vm.title) : ''});
  });
  const top = layers.sort(compareLayers).pop();
  return {id: top ? layerId(top.el) : 0, z: top?.z || 0, title: top?.title || ''};
}

const layerIds = new WeakMap();
let sequence = 0;
// 同名弹窗和同一组件重新打开都必须隔离。
function layerId(el) {
  if (!layerIds.has(el)) layerIds.set(el, ++sequence);
  return layerIds.get(el);
}

// 访问记录、可见性缓存和诊断只属于当前一次采集。异常消息可能携带表单值，禁止记录。
function createContext(warnings) {
  return {
    visited: new Set(),
    visibility: new WeakMap(),
    instanceIds: new WeakMap(),
    region: {tables: []},
    // 只登记所在区域，选定活动层后再投影。
    nlPageAddGraph(key, graph, identity) {
      if (!this.region.graphs) this.region.graphs = [];
      this.region.graphs.push({key, graph, identity});
    },
    warn(code, name) {
      if (warnings) warnings.push(name ? { code, name } : { code });
    }
  };
}

// 普通组件透明穿透。只有接入本地 Mixin 的组件才能执行状态方法。
function visit(vm, context, result) {
  if (!vm || context.visited.has(vm)) return;
  context.visited.add(vm);
  const parentMode = context.readonly;
  const region = context.region;
  const parentScope = context.chartScope;
  const outerTable = context.inTable;
  const outerContent = context.contentSelector;
  try {
    if (vm._inactive || vm._isDestroyed || vm._isBeingDestroyed || !isVisible(vm.$el, context.visibility)) return;
    if (vm.$options.pageStateProvider && vm.pageState?.ignore) return;
    const chart = vm.$options.nlPageChart;
    // 图表始终拥有自己的子树。禁读、未授权或填写回读时也不能把内部控件提升为独立表单。
    if (chart && (context.inChart || context.formsOnly)) return;
    if (context.inChart && (vm.pageState?.sensitive || vm.pageState?.readable === false || vm.pageState?.includeValue === false ||
      vm.$el.closest('[data-page-ignore],[aria-hidden="true"]'))) return;
    const table = vm.$options.nlPageTable;
    if (table && vm.pageState?.sensitive) return;
    if (outerTable instanceof Set && vm.$options.pageStateProvider && !vm.nlPageGetStateLayerElement &&
      !outerTable.has(vm.$el.closest('td,.tscard-body'))) {
      // 列表可声明独立正文区域，只有本轮登记的元素才能作为嵌套表单或列表的入口。
      if (!outerContent || !outerTable.has(vm.$el.closest(outerContent))) return;
      context.inTable = false;
    }
    // 兼容原有严格只读容器，未声明的表格和工具栏控件不在原授权范围。
    if (context.readonly && !context.inChart && table && !vm.pageState?.readable && !vm.pageState?.columns) return;
    if (context.readonly && !context.inChart && !chart && !table && !vm.pageState?.graphId && !vm.nlPageGetStateLayerElement && !vm.nlPageDescribeStandalone) {
      vm.$children.forEach(child => visit(child, context, result));
      return;
    }
    if (!vm.$options.pageStateProvider) {
      vm.$children.forEach(child => visit(child, context, result));
      return;
    }
    // 弹窗和背景独立记录表格，最终只把活动层交给聊天。
    if (vm.nlPageGetStateLayerElement) {
      context.region = {tables: []};
      context.chartScope = null;
      context.inTable = false;
    }
    if (chart) {
      const source = vm.nlPageChartSource(context);
      if (source) {
        if (!region.charts) region.charts = [];
        region.charts.push(source);
      }
      return;
    }
    if (table) {
      const nested = !!context.inTable;
      context.inTable = new Set();
      context.contentSelector = vm.$options.nlPageContentSelector;
      if (!nested) {
        const state = vm.nlPageGetState(context);
        if (state) {
          context.region.tables.push(state);
          if (!context.layers) result.push(state);
        }
      }
      // 表格和卡片列表本身没有写入能力，内嵌表单沿用原有组件的能力和字段定位。
      if (context.inChart || vm.pageState?.readable === false) return;

      vm.$children.forEach(child => visit(child, context, result));
      return;
    }
    const node = vm.nlPageGetState(context);
    if (!node) return;
    if (context.layers && node.type === 'dialog') {
      // 按实际挂载位置排序，Vue 子组件顺序不一定等于弹窗显示顺序。
      const el = vm.nlPageGetStateLayerElement();
      context.layers.push({ el, node, region: context.region, z: Number(window.getComputedStyle(el).zIndex) || 0 });
    } else {
      result.push(node);
    }
  } catch (error) {
    if (vm.$options.nlPageTable || vm.pageState?.graphId) context.region.status = 'unavailable';
    context.warn('collect-failed', vm.$options.name);
  } finally {
    context.readonly = parentMode;
    context.chartScope = parentScope;
    context.inTable = outerTable;
    context.contentSelector = outerContent;
    context.region = region;
  }
}

// 组件和页面入口共用同一遍历规则。
export function collectChildren(vm, context) {
  const children = [];
  vm.$children.forEach(child => visit(child, context, children));
  return children;
}

// 只合并组件状态方法明确投影的属性，不读取整份 props 或 data。
export function describeState(vm, context) {
  const self = vm.nlPageGetSelfState(context);
  if (!self) return null;
  const children = vm.nlPageGetChildrenState(context);
  const state = vm.nlPageMergeState(self, children, context);
  if (!state) return null;
  const config = vm.pageState || {};
  const ref = vm.$vnode && vm.$vnode.data && vm.$vnode.data.ref;
  state.name = stateText(config.key) || stateText(state.name) || stateText(ref);
  if (config.description) state.description = stateText(config.description);
  ['label', 'title', 'description'].forEach(key => {
    if (key in state) state[key] = stateText(state[key]);
  });
  context.instanceIds.set(state, vm._uid);
  return state;
}

// 单个组件同步调用时保留局部层级，不附加其他区域的独立弹窗。
export function collectComponent(vm) {
  const context = createContext();
  const result = [];
  visit(vm, context, result);
  return completeState(result[0], context);
}

// 同级弹窗按 DOM 中的先后排序，最后一个可见弹窗是当前活动层。
function compareLayers(a, b) {
  if (a.z !== b.z) return a.z - b.z;
  return a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

// 只从当前路由的业务实例开始，不涉及导航、聊天面板和缓存中的旧页面。
export function collectPage(route, options = {}, warnings, targets) {
  const context = createContext(warnings);
  context.targets = targets;
  context.formsOnly = options.formsOnly;
  context.layers = [];
  const matched = route && route.matched;
  const record = matched && matched[matched.length - 1];
  const view = record && record.instances.default;
  if (!view) {
    context.warn('missing-view');
    return null;
  }
  const children = [];
  visit(view, context, children);
  const page = children.length === 1 && children[0].type === 'page' ? children[0] : {
    type: 'page',
    name: stateText(route.name),
    title: stateText(route.meta && route.meta.title),
    children
  };
  standaloneDialogs.forEach(dialog => visit(dialog, context, children));
  const layers = context.layers.sort(compareLayers).map(({ node }) => node);
  // 若顶层业务弹窗未接入当前路由树，禁止回退到被遮挡的底层表单。
  if (options.layerId !== undefined) {
    const top = context.layers[context.layers.length - 1];
    if (options.layerId !== (top ? layerId(top.el) : 0)) return null;
  }
  page.active = !layers.length;
  if (layers.length) {
    const active = layers[layers.length - 1];
    active.active = true;
    page.children = options.activeOnly ? [active] : (page.children || []).concat(layers);
  }
  const region = context.layers[context.layers.length - 1]?.region || context.region;
  // 关联弹窗只继承明确引用的只读图，不继承背景表单，草稿不进入字段通道。
  if (region.relatedGraph) {
    page.children = [layers[layers.length - 1]];
    delete page.children[0].children;
    region.tables = [];
    delete region.headers;
  }
  for (const project of regionProjectors) {
    const data = project(region, context.region, options.details, options.identity);
    if (data.status) return {interactionMode: 'readonly', status: data.status};
    Object.assign(page, data);
  }
  if (region.status || region.tables.length) {
    region.tables.forEach(table => completeState(table, context));
    const snapshot = readonlyPage(page, region, region.tables);
    if (snapshot.status) return snapshot;
    // 保留字段对象和写入弱映射，不复制整个 Vue 子树。
    Object.assign(page, snapshot);
  } else {
    if ((region.chartScopes || region.charts) && region.viewMode) page.viewMode = region.viewMode;
    if (region.headers?.length) page.headers = region.headers;
    if (region.title) page.title = region.title;
    if (region.description) page.description = region.description;
  }
  if (page.charts || page.graphs || page.tables) {
    const writable = node => node.writable || node.children?.some(writable);
    page.interactionMode = writable(layers[layers.length - 1] || page) ? 'mixed' : 'readonly';
  }
  return completeState(page, context);
}
