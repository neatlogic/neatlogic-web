import { completeState, isVisible, stateText } from './state-filter.js';

// 通过 $createDialog 创建的独立根实例不在路由树内，只在显示期间保存引用。
const standaloneDialogs = new Set();
export function trackStandaloneDialog(vm, visible) {
  if (vm.$parent) return;
  if (visible) standaloneDialogs.add(vm);
  else standaloneDialogs.delete(vm);
}

// 访问记录、可见性缓存和诊断只属于当前一次采集。异常消息可能携带表单值，禁止记录。
function createContext(warnings) {
  return {
    visited: new Set(),
    visibility: new WeakMap(),
    instanceIds: new WeakMap(),
    warn(code, name) {
      if (warnings) warnings.push(name ? { code, name } : { code });
    }
  };
}

// 普通组件透明穿透。只有接入本地 Mixin 的组件才能执行状态方法。
function visit(vm, context, result) {
  if (!vm || context.visited.has(vm)) return;
  context.visited.add(vm);
  try {
    if (vm._inactive || vm._isDestroyed || vm._isBeingDestroyed || !isVisible(vm.$el, context.visibility)) return;
    if (!vm.$options.pageStateProvider) {
      vm.$children.forEach(child => visit(child, context, result));
      return;
    }
    if (vm.pageState && vm.pageState.ignore) return;
    const node = vm.nlPageGetState(context);
    if (!node) return;
    if (context.layers && node.type === 'dialog') {
      // 按实际挂载位置排序，Vue 子组件顺序不一定等于弹窗显示顺序。
      const el = vm.nlPageGetStateLayerElement();
      context.layers.push({ el, node, z: Number(window.getComputedStyle(el).zIndex) || 0 });
    } else {
      result.push(node);
    }
  } catch (error) {
    context.warn('collect-failed', vm.$options.name);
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
  page.active = !layers.length;
  if (layers.length) {
    const active = layers[layers.length - 1];
    active.active = true;
    page.children = options.activeOnly ? [active] : (page.children || []).concat(layers);
  }
  return completeState(page, context);
}
