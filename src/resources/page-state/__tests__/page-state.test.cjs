process.env.NODE_ENV ||= 'production';
// 用真实 Vue 组件树验证状态采集。替代外观控件和远程接口，保留表单渲染、插槽及弹窗迁移逻辑。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformSync } = require('@babel/core');
const { parse } = require('vue/compiler-sfc');
const { JSDOM } = require('jsdom');
const { cloneDeep, isEqual } = require('lodash');
const dom = new JSDOM('<html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = window.document;
global.Node = window.Node;
global.HTMLElement = window.HTMLElement;
global.getComputedStyle = window.getComputedStyle.bind(window);
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true });
const Vue = require('vue/dist/vue.common.js');
Vue.config.productionTip = false;
Vue.config.devtools = false;
const errors = [];
Vue.config.errorHandler = error => errors.push(error);
const src = path.resolve(__dirname, '../../..');
const page = 'views/pages/framework/users/';
const cache = new Map();
const components = {};
const translate = key => key;
Vue.prototype.$t = translate;
Vue.prototype.$utils = {
  equalStr: (a, b) => String(a) === String(b),
  isSame: isEqual, deepClone: cloneDeep,
  isEmpty: value => value == null || value === '' || (Array.isArray(value) && !value.length),
  isEmptyObj: value => !value || !Object.keys(value).length
};
const box = { render(h) { return h('div', this.$slots.default); } };
for (const name of ['Loading', 'DatePicker', 'Button', 'Input', 'i-switch', 'Tooltip', 'Checkbox', 'CheckboxGroup', 'Dropdown', 'DropdownMenu', 'Tag', 'Tabs', 'TabPane', 'Divider', 'Radio', 'RadioGroup', 'Steps', 'Step', 'Poptip']) {
  Vue.component(name, box);
}

// 仅加载测试涉及的控件，避免引入整个项目的业务入口。
function load(file) {
  const full = path.resolve(src, file);
  const filename = [full, full + '.js', full + '.vue', path.join(full, 'index.js')].find(p => fs.statSync(p, { throwIfNoEntry: false })?.isFile());
  assert.ok(filename, file);
  if (cache.has(filename)) return cache.get(filename);
  const source = fs.readFileSync(filename, 'utf8');
  const sfc = filename.endsWith('.vue') && parse({ source, filename });
  const code = transformSync(sfc ? sfc.script.content : source, {
    filename, babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  }).code;
  const output = { exports: {} };
  const dependency = name => {
    if (name === 'vue') return Vue;
    // 保留真实组件取数及聚合，只替换依赖浏览器画布的绘图引擎。
    if (name === '@/views/pages/framework/theme/themeUtils.js') return {getValueListByType: () => []};
    if (name === 'vue-grid-layout') return {GridLayout: box, GridItem: box};
    if (name === '@/resources/assets/js/screenfull.js') return {isEnabled: false};
    if (name === './charts' && filename.endsWith('dashboard-widget.vue')) return {};
    if (name === '@antv/g2plot') {
      class Plot {
        constructor(container, options) { this.options = options; this.chart = {}; }
        render() {}
        destroy() {}
        changeData(data) { this.options.data = data; }
      }
      return {Line: Plot, Pie: Plot};
    }
    if (name.endsWith('/UserCard/UserCard.vue') && filename.endsWith('TsCard.vue')) return box;
    if (name === '@/resources/import/component-manager.js' || name === '@/resources/import/component-manager') return {getComponent: () => null};
    if (name.endsWith('/alert-attr/index.js')) {
      return {
        const_level: load('community-module/alert/pages/alert/alert-attr/alertattr-const-level.vue').default,
        const_title: load('community-module/alert/pages/alert/alert-attr/alertattr-const-title.vue').default
      };
    }
    if (name.includes('v-custom-scrollbar')) return {};
    if (name === 'vuedraggable') return {props: ['tag'], render(h) { return h(this.tag || 'div', this.$slots.default); }};
    if (name === './quartz.less') return {};
    if (name === 'vue-codemirror') return {codemirror: {render: box.render, methods: {refresh() {}}}};
    if (name.startsWith('codemirror/') || name === './codemirror.less' || name === '@/resources/directives/clipboard.js') return {};
    if (name === 'neatlogic-ui/iview/components/date-picker') return {...box, components: {DatePickerPanel: box}};
    if (name === 'neatlogic-ui/iview/components/date-picker/util') return load(require.resolve(name));
    if (name === '@/resources/init.js') return { $t: translate };
    if (name === '@/resources/api/http.js') return {
      CancelToken: {source: () => ({cancel() {}})},
      async post(url, params, {headers}) {
        assert.ok(headers['neatlogic-validfield']);
        return {Status: 'OK', Return: false};
      }
    };
    if (name === '@/resources/assets/js/util.js') return Vue.prototype.$utils;
    if (name === '@/resources/directives/v-click-outside-x.js') return { directive: {} };
    if (name.includes('scroll-hidden') || name.includes('TsResizeHandle')) return {};
    if (filename.endsWith('TsCkeditor.vue') && (name.startsWith('./js/') || name.endsWith('/img-viewer.js'))) return {};
    if (name.startsWith('@/')) return load(name.slice(2));
    if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), name));
    return require(name);
  };
  new Function('require', 'module', 'exports', code)(dependency, output, output.exports);
  if (sfc && sfc.template) Object.assign(output.exports.default, Vue.compile(sfc.template.content));
  cache.set(filename, output.exports);
  return output.exports;
}
// 从表单实际注册表加载全部控件，新控件也自动进入覆盖检查。
const formControls = load('resources/plugins/TsForm/index.js').default;
Object.assign(components, formControls);
components.TsFormItem = load('resources/plugins/TsForm/TsFormItem.vue').default;
components.TsForm = load('resources/plugins/TsForm/TsForm.vue').default;
components.TsContain = load('resources/components/TsContain/TsContain.vue').default;
components.TsDialog = load('resources/plugins/TsDialog/TsDialog.vue').default;
components.CommonAuth = load(page + 'common/common-auth.vue').default;
const plugin = load('resources/page-state/index.js').default;
Vue.use(plugin);
let vm;
const route = { name: 'example', meta: { title: 'example' }, matched: [{ instances: {} }] };
Vue.prototype.$tsrouter = { currentRoute: route };
Vue.prototype.$route = route;

// 直接检查采集器的诊断信息，生产环境无需挂载控制台接口。
async function inspectPage(options) {
  await Vue.nextTick();
  const warnings = [];
  const state = load('resources/page-state/state-collector.js').collectPage(route, options, warnings);
  return {state, warnings};
}

test('普通 AI 聊天在两种构建模式下都能使用页面工具，控制台诊断仅用于开发', async () => {
  const api = Vue.prototype.$pageState;
  const chat = load('commercial-module/ai/pages/topnav/aichat/ai-page-chat-mixin.js').default;
  assert.equal(chat.computed.nlPageAvailable.call({enablePageTools: !!api.fillForm, getChatAgentName: () => 'AI_CHAT'}), true);
  const scope = api.createScope(api.activeLayer().id);
  for (const method of ['getState', 'searchOptions', 'fillForm']) assert.equal(typeof scope[method], 'function');
  assert.equal(typeof api.onLayerChange, 'function');
  if (process.env.NODE_ENV === 'development') {
    assert.equal(window.$pageState, api);
    assert.deepEqual((await api.inspect()).state, await api.getState());
  } else {
    assert.equal(window.$pageState, undefined);
    assert.equal(api.inspect, undefined);
  }
});

// 通过路由实例获取页面树，避免直接绑定某个子组件作为全局入口。
async function mount(options) {
  vm = new Vue({ components, ...options }).$mount();
  document.body.appendChild(vm.$el);
  route.matched[0].instances.default = vm;
  await Vue.nextTick();
  assert.deepEqual(errors.splice(0), []);
  return vm;
}
test.afterEach(() => {
  vm?.$destroy();
  document.body.replaceChildren();
  assert.deepEqual(errors.splice(0), []);
});
const flatten = state => [state, ...(state.children || []).flatMap(flatten)];
const field = (state, name) => flatten(state).find(node => node.name === name);

test('真实表单合并字段、读取未保存内容与插槽值，采集不执行校验或改变表单', async () => {
  const items = [
    { name: 'uuid', isHidden: true, type: 'text', value: 'secret-id' },
    { name: 'userId', label: 'ID', type: 'text', pageState: {includeValue: false}, maxlength: 50, validateList: ['required'], value: '' },
    { name: 'password', label: '密码', type: 'password', value: 'secret-pass', pageState: {includeValue: true} },
    { name: 'token', label: '令牌', type: 'slot', value: 'secret-token', pageState: {ignore: true} },
    { name: 'vipLevel', label: '等级', type: 'slot', value: 0, pageState: {includeValue: true} },
    { name: 'isActive', label: '激活', type: 'switch', value: 1, pageState: {includeValue: true} },
    { name: 'teamUuidList', label: '分组', type: 'userselect', multiple: true, groupList: ['team'], value: [], pageState: {includeValue:false} }
  ];
  await mount({
    data: { items },
    template: '<TsContain ref="main"><div slot="content"><TsForm ref="userForm" :item-list="items"><span slot="vipLevel">VIP</span><span slot="token">secret-token</span></TsForm></div></TsContain>'
  });
  const form = vm.$refs.userForm;
  const before = cloneDeep(items);
  const initial = vm.$refs.main.nlPageGetState();
  assert.equal(field(initial, 'userForm').children.length, 5);
  assert.equal(field(initial, 'userId').required, true);
  assert.equal(field(initial, 'userId').maxlength, 50);
  assert.equal(field(initial, 'userId').filled, false);
  assert.equal(field(initial, 'vipLevel').value, 0);
  assert.equal(field(initial, 'isActive').value, 1);
  assert.equal(field(initial, 'teamUuidList').selectedCount, 0);
  assert.deepEqual(items, before);
  const input = form.$children[0].$children[0];
  input.currentValue = 'secret-user';
  input.validMesage = 'secret-err';
  items[4].value = 1;
  items[5].value = 0;
  const user = form.$children.at(-1).$children[0];
  user.currentValue = ['team#secret-team'];
  user.selectedList = [{value: 'team#secret-team', text: 'secret-team'}];
  const state = await vm.$pageState.getState();
  assert.equal(field(state, 'userId').filled, true);
  assert.equal(field(state, 'userId').hasError, true);
  assert.equal(field(state, 'isActive').value, 0);
  assert.equal(field(state, 'isActive').filled, true);
  assert.equal(field(state, 'vipLevel').value, 1);
  assert.equal(field(state, 'teamUuidList').selectedCount, 1);
  assert.equal(field(initial, 'userId').filled, false);
  assert.deepEqual(state, await vm.$pageState.getState());
  assert.doesNotMatch(JSON.stringify([state, await inspectPage()]), /secret-|validMesage|validateList/);
});

test('透传无标记组件并跳过不可见区域，错误节点不阻断其他字段', async () => {
  const base = load('resources/page-state/mixins/base-state-mixin.js').default;
  let called = false;
  const Wrapper = { render: box.render, methods: { getState() { called = true; } } };
  const Broken = { render: box.render, mixins: [base], methods: { nlPageGetSelfState() { throw Error('secret-detail'); } } };
  await mount({
    components: {...components, Wrapper, Broken},
    data: { visible: false },
    template: `<div><Broken/><Wrapper><Wrapper><TsFormInput name="keep" disabled /></Wrapper></Wrapper>
      <section v-show="visible"><TsFormInput name="hidden"/></section>
      <section style="visibility:hidden"><TsFormInput name="tab"/></section>
      <TsFormItem :pageState="{ignore:true}"><TsFormInput name="skip"/></TsFormItem>
      <TsFormInput ref="removed" name="detached"/></div>`
  });
  vm.$refs.removed.$el.remove();
  const {state, warnings} = await inspectPage();
  assert.ok(warnings.length);
  assert.doesNotMatch(JSON.stringify(warnings), /secret-detail/);
  assert.equal(called, false);
  assert.deepEqual(state.children.map(node => node.name), ['keep']);
  assert.equal(field(state, 'keep').editable, false);
  vm.visible = true;
  assert.ok(field(await vm.$pageState.getState(), 'hidden'));
});

test('真实弹窗移动至 body 后仍正确分层，独立弹窗关闭后消失', async () => {
  await mount({
    data: { show: true },
    template: `<div><TsFormInput name="background"/>
      <TsDialog :isShow="show" :zindex="1500" title="业务"><TsFormInput name="dialogField"/></TsDialog>
      <TsDialog :isShow="true" :pageState="{ignore:true}" title="调试"/></div>`
  });
  const state = await vm.$pageState.getState();
  assert.equal(state.children.length, 2);
  assert.equal(state.children.at(-1).active, true);
  assert.ok(field(state.children.at(-1), 'dialogField'));
  assert.equal(field(await vm.$pageState.getState({activeOnly:true}), 'background'), undefined);
  const Dialog = Vue.extend(components.TsDialog);
  const extra = new Dialog({propsData: {isShow: true, zindex: 3000, title: '独立'}}).$mount();
  document.body.appendChild(extra.$el);
  try {
    const active = await vm.$pageState.getState({activeOnly:true});
    assert.equal(active.children.length, 1);
    assert.equal(active.children[0].title, '独立');
    extra.isShow = false;
    vm.show = false;
    assert.deepEqual((await vm.$pageState.getState()).children.map(node => node.name), ['background']);
  } finally {
    extra.$destroy();
  }
});

test('独立控件遵守包装项的敏感标记，缺失、重复标识和不安全声明可诊断', async () => {
  await mount({
    template: `<div>
      <TsFormItem name="private" :pageState="{ sensitive: true }">
        <TsFormInput ref="inside" value="secret-content" :pageState="{ includeValue: true }"/>
      </TsFormItem>
      <TsFormInput name="duplicate"/><TsFormInput name="duplicate"/><TsFormInput/>
    </div>`
  });
  const inspection = await inspectPage();
  assert.doesNotMatch(JSON.stringify([inspection, vm.$refs.inside.nlPageGetState()]), /secret-content/);
  const codes = inspection.warnings.map(w => w.code);
  for (const code of ['missing-name', 'duplicate-name', 'sensitive-value']) assert.ok(codes.includes(code));
});

test('授权状态和界面共用直接授权、继承和只读规则，不传来源', async () => {
  await mount({
    data: {
      groups: [{name: 'g', displayName: '组', authVoList: [{name: 'a', displayName: '查看'}, {name: 'b', displayName: '编辑'}]}],
      role: {g: ['a']}, readonly: false
    },
    template: '<CommonAuth ref="auth" :authList="groups" :authRoleSelectList="role" :readOnly="readonly"/>'
  });
  const auth = vm.$refs.auth;
  const rows = () => auth.nlPageGetState().groups[0].permissions.map(item => [item.checked, item.editable]);
  assert.deepEqual(rows(), [[true, false], [false, true]]);
  auth.handleCheckAll(vm.groups[0]);
  assert.deepEqual(rows(), [[true, false], [true, true]]);
  auth.handleCheckAll(vm.groups[0]);
  assert.deepEqual(rows(), [[true, false], [false, true]]);
  vm.readonly = true;
  await Vue.nextTick();
  assert.deepEqual(rows(), [[true, false], [false, false]]);
});

test('按模块筛选后只采集可见权限，清空后恢复完整快照', async () => {
  await mount({
    data: {
      groups: [
        {name: 'process', displayName: 'IT服务', authVoList: [{name: 'PROCESS_BASE', displayName: '基础权限'}]},
        {name: 'other', displayName: '其他', authVoList: [{name: 'HIDDEN_AUTH', displayName: '不可见权限'}]}
      ],
      authModule: 'process'
    },
    template: '<CommonAuth ref="auth" :authList="groups" :authModule="authModule" readOnly/>'
  });
  const snapshot = () => vm.$refs.auth.nlPageGetState();
  assert.deepEqual(snapshot().groups.map(group => group.name), ['process']);
  assert.equal(snapshot().groups[0].permissions[0].editable, false);
  assert.doesNotMatch(JSON.stringify(await inspectPage()), /HIDDEN_AUTH/);
  vm.authModule = null;
  await Vue.nextTick();
  assert.deepEqual(snapshot().groups.map(group => group.name), ['process', 'other']);
});

test('测试副本只保留读取接口和 ID 唯一性校验，路由不进入生产环境', () => {
  const source = fs.readFileSync(path.resolve(src, page, 'user-addview-test.vue'), 'utf8');
  assert.doesNotMatch(source, /saveUser|saveAuth|[rR]esetUserToken|getUserToken|saveProfile|beforeRouteLeave/);
  assert.match(source, /name: 'searchUrl',\s*url: '\/api\/rest\/user\/save',\s*key: 'userId'/);
  const router = fs.readFileSync(path.resolve(src, page, '../router.js'), 'utf8');
  const block = router.slice(router.lastIndexOf("if (process.env.NODE_ENV === 'development')"));
  assert.match(block, /path: '\/user-addview-test'[\s\S]*ismenu: false,[\s\S]*authority: 'USER_MODIFY'/);
});

test('显式开放的输入和选择器包含实时值，旧快照不会随删除改变', async () => {
  await mount({
    template: `<div><TsFormInput ref="input" name="userName" :pageState="{includeValue:true}"/>
      <UserSelect ref="teams" :multiple="true" :groupList="['team']" :pageState="{includeValue:true}"/></div>`
  });
  const {input, teams} = vm.$refs;
  input.currentValue = '测试用户';
  teams.currentValue = ['team#1', 'team#2'];
  teams.selectedList = [{ value: 'team#2', text: '运维', fullPath: '不输出路径' }];
  const snapshot = await vm.$pageState.getState();
  assert.equal(field(snapshot, 'userName').value, '测试用户');
  assert.deepEqual(field(snapshot, 'teams').displayValue, [null, '运维']);
  assert.doesNotMatch(JSON.stringify(snapshot), /不输出路径/);
  teams.currentValue.pop();
  input.currentValue = '';
  assert.deepEqual(field(snapshot, 'teams').value, ['team#1', 'team#2']);
  assert.deepEqual(teams.nlPageGetState().value, ['team#1']);
  assert.equal(input.nlPageGetState().value, '');
});

test('按可见表单填写，保留零值并拒绝敏感、禁用、隐藏和未开放的字段', async () => {
  const pageState = {includeValue: true, writable: true};
  const items = [
    {name: 'userName', type: 'text', value: '', maxlength: 8, pageState},
    {name: 'vipLevel', type: 'slot', value: 0, pageState: {...pageState, allowedValues: [0, 1]}},
    {name: 'isActive', type: 'switch', value: 1, pageState},
    {name: 'password', type: 'password', value: '', pageState},
    {name: 'locked', type: 'text', disabled: true, pageState},
    {name: 'other', type: 'text', pageState: {includeValue: true, writable:false}}
  ];
  await mount({
    data: { items, show: true },
    template: '<div v-show="show"><TsForm ref="userForm" :item-list="items"><span slot="vipLevel">VIP</span></TsForm></div>'
  });
  const fill = values => vm.$pageState.fillForm('userForm', values);
  const result = await fill({userName: 'Demo', vipLevel: 1, isActive: 0});
  assert.deepEqual(result.errors, []);
  assert.deepEqual(items.slice(0, 3).map(item => item.value), ['Demo', 1, 0]);
  assert.equal(field(result.state, 'isActive').value, 0);
  assert.deepEqual(field(result.state, 'vipLevel').allowedValues, [0, 1]);
  for (const invalid of [{password: 'secret'}, {locked: 'x'}, {other: 'x'}, {missing: 0}, {vipLevel: 2}, {isActive: '0'}]) {
    const rejected = await fill({userName: 'Other', ...invalid});
    assert.equal(rejected.ok, false);
    assert.deepEqual(rejected.updated, []);
    assert.doesNotMatch(JSON.stringify(rejected), /secret/);
    assert.equal(items[0].value, 'Demo');
  }
  assert.equal((await fill({userName: '0123456789'})).ok, false);
  vm.show = false;
  assert.equal((await fill({vipLevel: 0})).ok, false);
});

test('组件声明安全解析能力时可以回显陌生标识，异步解析中途发生冲突则停止', async () => {
  const pageState = {includeValue: true, writable: true};
  const items = [
    {name: 'roles', type: 'userselect', multiple: true, groupList: ['role'], value: [], pageState},
    {name: 'userName', type: 'text', value: 'old', pageState}
  ];
  await mount({
    data: {items},
    template: '<TsForm ref="userForm" :item-list="items"/>'
  });
  const [roles, input] = vm.$refs.userForm.$children.map(item => item.$children[0]);
  const fill = values => vm.$pageState.fillForm('userForm', values);
  const original = roles.nlPageGetCapabilities();
  roles.nlPageGetCapabilities = () => ({
    ...original,
    async resolveOptions(keys) {
      input.currentValue = 'manual';
      input.onChangeValue();
      return keys.includes('role#123') ? [{value: 'role#123', text: 'role'}] : [];
    }
  });
  const result = await fill({roles: ['role#123'], userName: 'auto'});
  assert.deepEqual(result.errors, [{field: 'userName', code: 'state-changed'}]);
  assert.deepEqual(result.updated, []);
  assert.equal(items[1].value, 'manual');
  assert.deepEqual(items[0].value, []);
  assert.equal((await fill({roles: ['role#123']})).ok, true);
  assert.equal((await fill({roles: ['team#123']})).ok, false);
  assert.equal((await fill({roles: ['role#missing']})).ok, false);
  assert.equal((await fill({roles: ['role#123', 'role#123']})).ok, false);
});

test('活动层存在重名表单时拒绝写入', async () => {
  const items = [{name: 'userName', type: 'text', value: 'old', pageState: {includeValue: true, writable: true}}];
  await mount({
    data: {items},
    template: '<div><TsForm v-for="i in 2" :key="i" ref="userForm" :item-list="items"/></div>'
  });
  const result = await vm.$pageState.fillForm('userForm', {userName: 'new'});
  assert.deepEqual(result.errors, [{code: 'form-unavailable'}]);
  assert.equal(items[0].value, 'old');
});

test('角色选择复用手动检索参数和原始候选，隔离操作轮次、筛选条件与已选对象', async () => {
  const pageState = {includeValue: true, writable: true};
  const changes = [];
  const items = [{name: 'roles', type: 'userselect', multiple: true, groupList: ['role'], value: [], pageState,
    onChange: values => changes.push([...values])}];
  await mount({data: {items}, template: '<TsForm ref="userForm" :item-list="items"/>'});
  const roles = vm.$refs.userForm.$children[0].$children[0];
  const requests = [];
  const first = {value: 'role#1', text: '管理员', fullPath: 'A/管理员', internal: 'private'};
  const second = {value: 'role#2', text: '管理员', fullPath: 'B/管理员'};
  roles.$api = {common: {async getUserRoleTeam(params) {
    requests.push(params);
    return {Status: 'OK', Return: [{dataList: [first, second, {value: 'role#3', text: 'disabled', _disabled: true}]}]};
  }}};
  const scope = vm.$pageState.createScope();
  const fill = roles => scope.fillForm('userForm', {roles});
  const search = () => scope.searchOptions('userForm', 'roles', '管理员');
  assert.equal((await fill(['role#1'])).errors[0].code, 'search-required');
  assert.equal(requests.length, 0);
  const result = await search();
  assert.deepEqual(requests, [roles.getSearchParams('管理员', 1, roles.pageSize)]);
  assert.equal(result.options.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /private|disabled/);
  assert.equal((await vm.$pageState.createScope().fillForm('userForm', {roles:['role#1']})).ok, false);
  assert.equal((await fill(['role#1'])).ok, true);
  assert.equal(roles.selectedList[0], first);
  assert.deepEqual((await fill(['role#1'])).updated, []);
  assert.deepEqual(changes, [['role#1']]);
  assert.equal((await fill(['role#2', 'role#1'])).ok, true);
  assert.deepEqual(changes[1], ['role#2', 'role#1']);
  assert.equal((await fill(['role#1'])).ok, true);
  assert.equal(requests.length, 1);
  vm.$set(items[0], 'excludeList', ['role#2']);
  await Vue.nextTick();
  assert.equal((await fill(['role#2'])).errors[0].code, 'search-required');
  assert.deepEqual(items[0].value, ['role#1']);
  assert.equal(requests.length, 1);
  assert.equal((await fill([])).ok, true);
  assert.deepEqual(items[0].value, []);
  await search();
  const original = Vue.prototype.$tsrouter.currentRoute;
  try {
    Vue.prototype.$tsrouter.currentRoute = {...original};
    assert.equal((await fill(['role#1'])).errors[0].code, 'search-required');
  } finally {
    Vue.prototype.$tsrouter.currentRoute = original;
  }
});

test('其他组件保留旧方法名，按能力声明接入不同来源的选项', async () => {
  const {default: mixin, fieldState, registerWriter} = load('resources/page-state/mixins/form/form-state-mixin.js');
  const Other = {
    mixins: [mixin],
    render: box.render,
    data() { return {value: '', selected: []}; },
    methods: {
      getState() { return '原有方法'; },
      getSelfState() { throw Error('不应调用'); },
      nlPageGetSelfState(ctx) {
        const node = fieldState(this, 'custom', this.value, ctx);
        registerWriter(ctx, node, this);
        return node;
      },
      nlPageGetCapabilities() {
        return {
          selectedOptions: () => this.selected,
          searchOptions: async keyword => ({options: [{value: 'A', text: keyword}]}),
          selectOptions: options => { this.selected = options; this.value = options[0].value; }
        };
      }
    }
  };
  const base = load('resources/page-state/mixins/base-state-mixin.js').default;
  await mount({
    components: {Other}, mixins: [base],
    methods: { nlPageGetSelfState() { return {type: 'form', name: 'otherForm', editable: true}; } },
    template: '<div><Other ref="other" name="choice" :pageState="{writable:true,includeValue:true}"/></div>'
  });
  assert.equal(vm.$refs.other.getState(), '原有方法');
  const api = vm.$pageState;
  const result = await api.searchOptions('otherForm', 'choice', '选项');
  assert.equal(result.options[0].value, 'A');
  assert.equal((await api.fillForm('otherForm', {choice: 'A'})).ok, true);
  assert.equal(vm.$refs.other.value, 'A');
});

// 同名弹窗重开必须更换目标，局部调试弹窗不参与排序。
test('活动层以实际弹窗实例为准，关闭和同名重开通知订阅者', async () => {
  await mount({
    data: {show: true, nested: false},
    template: `<div>
      <TsDialog :isShow="show" title="业务" :zindex="2100"/>
      <TsDialog :isShow="nested" title="业务" :zindex="2200"/>
      <TsDialog :isShow="true" :pageState="{ignore:true}" :zindex="2300"/>
    </div>`
  });
  const api = vm.$pageState;
  const first = api.activeLayer();
  assert.equal(first.z, 2100);
  const scope = api.createScope(first.id);
  assert.ok(await scope.getState({activeOnly: true}));
  const changes = [];
  const off = api.onLayerChange(() => changes.push(api.activeLayer().id));
  vm.nested = true;
  await Vue.nextTick();
  assert.equal(api.activeLayer().z, 2200);
  assert.equal(await scope.getState({activeOnly: true}), null);
  vm.nested = false;
  await Vue.nextTick();
  assert.equal(api.activeLayer().id, first.id);
  vm.show = false;
  await Vue.nextTick();
  assert.equal(api.activeLayer().id, 0);
  vm.show = true;
  await Vue.nextTick();
  await Vue.nextTick();
  off();
  assert.notEqual(api.activeLayer().id, first.id);
  assert.equal(await scope.getState({activeOnly: true}), null);
  assert.ok(changes.includes(0));
  assert.equal(changes.at(-1), api.activeLayer().id);
});

// 复用矩阵页面真实配置、类型联动及组件，只替换远程选项和保存入口。
test('添加矩阵未声明 pageState 时，文本及类型可填写并联动配置项', async () => {
  global.BASEURLPREFIX = '';
  const matrix = load('views/pages/framework/matrix/matrix-overview.vue').default;
  const tools = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    data: matrix.data,
    methods: {
      allHidden: matrix.methods.allHidden,
      showAttribute() {},
      cmdbList() { this.addAtrixForm.ciId.dataList = [{text: '服务器', value: 77}]; }
    },
    created() {
      this.addAtrixForm.type.dataList = [{value: 'custom', text: '自定义'}, {value: 'cmdbci', text: '配置项', key: 'ciId'}];
    },
    template: '<TsDialog :isShow="true" title="添加矩阵"><TsForm ref="addAtrixForm" :item-list="addAtrixForm"/></TsDialog>'
  });
  const api = vm.$pageState.createScope(vm.$pageState.activeLayer().id);
  const snapshot = tools.compactPage(await api.getState({activeOnly: true}));
  assert.equal(snapshot.dialogTitle, '添加矩阵');
  assert.deepEqual(snapshot.forms[0].fields.map(f => [f.name, f.writable]), [['name', true], ['label', true], ['type', true]]);
  assert.equal(snapshot.forms[0].fields[2].options[1].text, '配置项');
  const turn = tools.createPageTurn(snapshot, api, () => true, assert.fail);
  const run = (callId, name, args) => turn.execute({callId, name, arguments: {form: 'addAtrixForm', ...args}});
  const result = await run('1', 'fill_form', {values: {name: 'AI测试', label: 'aidata', type: 'cmdbci'}});
  assert.deepEqual(result.completed, ['name', 'label', 'type']);
  assert.equal(snapshot.forms[0].fields[2].value, 'custom');
  assert.ok(result.pageContext.forms[0].fields.find(item => item.name === 'ciId' && item.writable));
  assert.equal((await run('2', 'search_options', {field: 'ciId', keyword: '服务器'})).value, 77);
  assert.equal((await run('3', 'fill_form', {values: {ciId: '77'}})).status, 'filled');
  assert.equal(vm.addAtrixForm.ciId.value, 77);
  const invalid = await run('4', 'fill_form', {values: {label: 'ai_data'}});
  assert.equal(invalid.status, 'failed');
  assert.deepEqual(invalid.completed, []);
});

// 禁用选项、无效日期和敏感字段不能通过默认策略写入。
test('复选与日期复用组件事件，默认屏蔽敏感值', async () => {
  const items = [
    {name: 'tags', type: 'checkbox', dataList: [{text: '甲', value: 0}, {text: '乙', value: 1, disabled: true}]},
    {name: 'day', type: 'date', value: ''},
    {name: 'credential', type: 'text', value: 'private-test'}
  ];
  await mount({data: {items}, template: '<TsForm ref="demo" :item-list="items"/>'});
  const api = vm.$pageState;
  const result = await api.fillForm('demo', {tags: [0], day: '2026-12-17'});
  assert.deepEqual(result.errors, []);
  assert.deepEqual(items.map(item => item.value), [[0], '2026-12-17', 'private-test']);
  assert.doesNotMatch(JSON.stringify(result), /private-test/);
  for (const data of [{tags: [1]}, {day: '2026-02-30'}, {credential: 'x'}]) assert.equal((await api.fillForm('demo', data)).ok, false);
});

// 远程搜索走组件原有的参数和响应映射，不影响下拉框正在浏览的页码。
test('选择器复用动态数据源并隔离分页和候选范围', async () => {
  const mixin = load('resources/page-state/mixins/form/ts-form-select-state-mixin.js').default;
  const {createOptionScope} = load('resources/page-state/option-scope.js');
  const scope = createOptionScope(() => 'page');
  const methods = components.TsFormSelect.methods;
  const field = {
    $options: {methods}, setNodeList: methods.setNodeList, $utils: Vue.prototype.$utils,
    rootName: 'result.rows', textName: 'title', valueName: 'id', keyword: 'q',
    params: {group: 1}, ajaxType: 'post', dynamicUrl: '/test', pageSize: 10,
    pageCount: 8, reachPage: 6, selectedList: [{id: 9, title: '固定', disabled: true}], multiple: true,
    moreSearchTip: {disabled: true},
    async $https({data}) {
      assert.deepEqual(data, {currentPage: 1, pageSize: 10, q: '甲', group: 1});
      return {Status: 'OK', Return: {pageCount: 2, currentPage: 1, result: {rows: [{id: 1, title: '甲'}, {id: 2, title: '甲乙', disabled: true}]}}};
    }
  };
  field.$https.CancelToken = {source: () => ({})};
  field.nlPageSearchOptions = mixin.methods.nlPageSearchOptions.bind(field);
  const writer = {field, actions: mixin.methods.nlPageGetCapabilities.call(field)};
  const result = await scope.search(writer, '甲');
  assert.deepEqual(result, {more: true, options: [{value: 1, text: '甲', path: ''}]});
  assert.deepEqual([field.pageCount, field.reachPage], [8, 6]);
  assert.equal((await scope.prepare(writer, [1], true)).code, 'field-unavailable');
  assert.ok((await scope.prepare(writer, [9, 1], true)).valid());
  field.params.group = 2;
  assert.equal((await scope.prepare(writer, [9, 1], true)).code, 'search-required');
});

// 直接挂载报表编辑模板，只替换数据源画布，不依赖后台接口。
test('报表模板顶部独立控件自动成组，原有绑定可回读且重复采集不增加监听', async () => {
  const report = load('views/pages/report/report/report-edit.vue').default;
  const tools = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({...report, components: {...components, ReportContent: box}, methods: {...report.methods, $hasBack: () => false}});
  const api = vm.$pageState;
  const counts = () => vm.$children[0].$children.map(child => child._scope.effects.length);
  const before = counts();
  const page = tools.compactPage(await api.getState());
  assert.deepEqual(page, tools.compactPage(await api.getState()));
  assert.deepEqual(counts(), before);
  const [form] = page.forms;
  assert.match(form.name, /^virtualForm_/);
  assert.deepEqual(form.fields.map(item => item.name), ['name', 'type', 'authList', 'isActive']);
  assert.equal(form.fields[0].label, 'page.name');
  assert.ok(form.fields.every(item => item.writable));
  assert.ok(form.fields[2].capabilities.searchOptions);
  const turn = tools.createPageTurn(page, api, () => true, assert.fail);
  const values = {name: '演示报表', type: '演示分类', isActive: 1};
  const receipt = await turn.execute({name: 'fill_form', callId: 'test', arguments: {form: form.name, values}});
  assert.deepEqual(receipt.completed, Object.keys(values));
  for (const key of Object.keys(values)) assert.equal(vm.reportData[key], values[key]);
});

// 重名或动态字段不能让模型误写，嵌套容器和真实表单各自独立。
test('虚拟表单分离同名路径并排除动态绑定和敏感值', async () => {
  await mount({
    data: {a: {name: '', password: 'private-value'}, b: {name: ''}, rows: ['hidden-value'], index: 0, items: [{name: 'real', type: 'text'}]},
    template: `<TsContain><div slot="content">
      <TsFormInput v-model="a.name"/><TsFormInput v-model="b.name"/>
      <TsFormInput v-model="a.password" :pageState="{key:'safe'}"/>
      <TsFormInput v-model="rows[index]" ref="dynamic"/>
      <TsFormInput name="conflict"/><TsFormInput name="conflict"/>
      <TsForm ref="normal" :item-list="items"/>
      <TsContain><TsFormInput slot="content" v-model="a.name"/></TsContain>
    </div></TsContain>`
  });
  const api = vm.$pageState;
  const state = await api.getState();
  const forms = flatten(state).filter(item => item.type === 'form');
  assert.equal(forms.length, 3);
  assert.doesNotMatch(JSON.stringify(state), /private-value|hidden-value/);
  assert.deepEqual(forms[0].children.map(item => item.name), ['a.name', 'b.name', 'safe']);
  assert.equal((await api.fillForm(forms[0].name, {'b.name': 'ok'})).ok, true);
  assert.equal(vm.b.name, 'ok');
  assert.equal(vm.a.name, '');
  for (const key of ['safe', 'dynamic', 'conflict']) assert.equal((await api.fillForm(forms[0].name, {[key]: 'x'})).ok, false);
});

// 扫描所有参与采集的 Mixin 源码，避免新增状态监听。
test('状态增强与页面对话 Mixin 不声明 Vue 监听', () => {
  const files = [
    ...fs.readdirSync(path.join(src, 'resources/page-state/mixins'), {recursive: true})
      .filter(file => file.endsWith('.js')).map(file => 'resources/page-state/mixins/' + file),
    page + 'common/common-auth-state-mixin.js', page + 'user-addview-test-state-mixin.js',
    'commercial-module/ai/pages/topnav/aichat/ai-page-chat-mixin.js'
  ];
  for (const file of files) assert.doesNotMatch(fs.readFileSync(path.join(src, file), 'utf8'), /\bwatch\s*:|\$watch\s*\(|\bMutationObserver\b|\bsetInterval\s*\(/, file);
});

// 弹窗重渲染不应循环触发通知，只有层级变化时才通知。
test('弹窗仅在实际层级变化时通知', async () => {
  await mount({data: {z: 2100, title: '一'}, template: '<TsDialog :isShow="true" :zindex="z" :title="title"/>'});
  const changes = [];
  const off = vm.$pageState.onLayerChange(() => changes.push(vm.$pageState.activeLayer().z));
  try {
    vm.title = '二';
    await Vue.nextTick();
    await Vue.nextTick();
    assert.deepEqual(changes, []);
    vm.z = 2300;
    await Vue.nextTick();
    await Vue.nextTick();
    assert.deepEqual(changes, [2300]);
  } finally {
    off();
  }
});

// 使用报表实际 XML 编辑器声明和真实 TsCodemirror，替换底层绘制控件。
test('数据源编辑器通过同步绑定读写 XML，范例、敏感及未命名编辑器不输出正文', async () => {
  const source = fs.readFileSync(path.join(src, 'views/pages/report/report/report-content.vue'), 'utf8');
  const editor = source.match(/<TsCodemirror\s+class="report-xml-code"[^>]*><\/TsCodemirror>/)[0];
  const tools = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    data: {sql: null, updates: 0, secret: 'private-value', script: '{}'},
    template: `<TsContain><div slot="content">
      ${editor.replace('<TsCodemirror', '<TsCodemirror @change="updates++"')}
      <TsCodemirror :isReadOnly="true" :pageState="{key:'example'}" value="private-example"/>
      <TsCodemirror :config="{readOnly:true}" v-model="secret"/>
      <TsCodemirror :pageState="{sensitive:true,key:'protected'}" :value.sync="secret"/>
      <TsCodemirror :value.sync="secret"/>
      <TsCodemirror codeMode="json" v-model="script"/>
    </div></TsContain>`
  });
  const api = vm.$pageState;
  const page = tools.compactPage(await api.getState());
  assert.doesNotMatch(JSON.stringify(page.forms), /private-|example/);
  const [form] = page.forms;
  const sql = form.fields.find(item => item.name === 'sql');
  assert.deepEqual([sql.label, sql.codeMode, sql.value, sql.writable], ['term.report.datasourceconfig', 'xml', '', true]);
  const before = vm.updates;
  const xml = '<root>\n  <!-- demo -->\n</root>';
  const turn = tools.createPageTurn(page, api, () => true, assert.fail);
  const result = await turn.execute({callId: 'xml', name: 'fill_form', arguments: {form: form.name, values: {sql: xml, script: '[]'}}});
  assert.deepEqual(result.completed, ['sql', 'script']);
  assert.equal(vm.sql, xml);
  assert.equal(vm.script, '[]');
  assert.equal(vm.updates, before + 1);
  assert.equal((await api.fillForm(form.name, {sql: 12})).ok, false);
  assert.equal((await api.fillForm(form.name, {protected: 'x'})).ok, false);
  vm.sql = '<changed/>';
  assert.equal(field(await api.getState(), 'sql').value, vm.sql);
});

// 使用真实表体、插槽和固定表头，底层拖动与滚动条由测试环境替换。
test('只读容器从主表体采集可见文字，勾选、父子关系和权限互相隔离', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  components.TsTable = load('resources/components/TsTable/TsTable.vue').default;
  const rows = [{id: 'private-id', title: '主行', count: 1, open: true}, {id: 'private-child', parent: 'private-id', title: '子行'}];
  await mount({
    data: {
      rows, selected: [], loading: false, enabled: true, supported: true,
      columns: [{key:'selection'}, {key:'title',title:'标题'}, {key:'hidden',title:'隐藏',isShow:false},
        {key:'attrs',title:'属性'}, {key:'token',title:'标识'}, {key:'other',title:'其他'}, {key:'action'}]
    },
    template: `<TsContain :pageState="{mode:'readonly',title:'当前视图',loading,available:supported,viewMode:'tree'}">
      <TsFormSwitch slot="topLeft" v-model="enabled"/>
      <TsTable slot="content" keyName="id" resizeKey="test" :fixedHeader="true" :canExpand="true"
        :value="selected" :tbodyList="rows" :theadList="columns"
        :pageState="{readable:true,columns:{title:true,attrs:['ok'],token:true,hidden:true,action:true},parentKey:'parent',childCountKey:'count',expandedKey:'open'}">
        <template #title="{row}"><span>{{row.title}}</span><button>private-action</button><i style="display:none">private-text</i><table><tr><td>private-nested</td></tr></table></template>
        <template #attrs><span data-page-field="ok">可见</span><span data-page-field="other">private-field</span></template>
        <template #other>private-other</template><template #action>private-action</template><template #token>private-token</template>
        <template #expand>private-pager</template>
      </TsTable>
    </TsContain>`
  });
  const api = vm.$pageState;
  const state = await api.getState();
  assert.equal(state.interactionMode, 'readonly');
  assert.equal(state.title, '当前视图');
  assert.doesNotMatch(JSON.stringify(state), /private-|enabled/);
  const [table] = state.tables;
  assert.deepEqual(table.columns, ['标题','属性']);
  assert.deepEqual(table.rows[0], {rowNumber:1, childCount:1, expanded:true, values:['主行','可见']});
  assert.equal(table.rows[1].parentRowNumber, 1);
  vm.selected = ['private-child'];
  await Vue.nextTick();
  const selection = (await api.getState()).tables[0];
  assert.equal(selection.scope, 'selected');
  assert.deepEqual(selection.rows, [{rowNumber:2,values:['子行','可见']}]);
  vm.rows[1].title = '已刷新';
  assert.equal((await api.getState()).tables[0].rows[0].values[0], '已刷新');
  assert.equal(selection.rows[0].values[0], '子行');
  vm.selected = ['gone'];
  await Vue.nextTick();
  assert.equal((await api.getState()).status, 'staleSelection');
  vm.loading = true;
  assert.equal((await api.getState()).status, 'loading');
  vm.loading = false;
  vm.supported = false;
  assert.equal((await api.getState()).status, 'unsupported');
});

// 同一公共组件采集无业务插槽的普通列表，限制整页行数和字节数。
test('普通表格按完整行截断，未授权表格和只读页面内的输入不允许写入', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  components.TsTable = load('resources/components/TsTable/TsTable.vue').default;
  await mount({
    data: {rows: Array.from({length: 55}, (_, i) => ({name:'设备'+i})), columns:[{key:'name', title:'设备名称'}], value:'private-input'},
    template: `<TsContain :pageState="{mode:'readonly'}"><div slot="content">
      <TsFormInput v-model="value"/>
      <TsTable ref="devices" :tbodyList="rows" :theadList="columns" :pageState="{readable:true,columns:['name']}"/>
      <TsTable :tbodyList="[{name:'private-row'}]" :theadList="columns"/>
    </div></TsContain>`
  });
  const api = vm.$pageState;
  const first = await api.getState();
  assert.equal(first.tables.length, 1);
  assert.equal(first.tables[0].includedCount, 50);
  assert.equal(first.tables[0].rows[0].values[0], '设备0');
  assert.equal(first.tables[0].truncated, true);
  assert.doesNotMatch(JSON.stringify(first), /private-/);
  assert.equal((await api.fillForm('devices', {value:'x'})).ok, false);
  vm.rows = vm.rows.map(() => ({name:'中'.repeat(600)}));
  await Vue.nextTick();
  const last = await api.getState();
  assert.ok(Buffer.byteLength(JSON.stringify(last)) <= 32768);
  assert.equal(last.tables[0].rows[0].values[0].length, 500);
  assert.ok(last.tables[0].includedCount < 50);
});

// 挂载告警页原模板和列渲染器，不启动真实查询、自动刷新或路由生命周期。
test('告警管理按当前视图和真实展示列采集，勾选后不携带其他行', async () => {
  global.COMMERCIAL_MODULES = [];
  global.localStorage = {getItem: () => null, setItem: () => {}};
  Vue.directive("auth", () => {});
  Vue.component("Badge", {props:["text"],render(h){return h("span",this.text);}});
  Vue.prototype.$AuthUtils = {hasRole: () => false, getCurrentUser: () => ({})};
  global.GLOBAL_TABLESTRYLE = '';
  const folder = 'community-module/alert/pages/alert/';
  const page = load(folder + 'alert-manage.vue').default;
  const theadList = [{key:'const_title',title:'标题'}, {key:'const_level',title:'级别'}, {key:'attr_custom',title:'扩展'}];
  const tbodyList = [
    {id:'a1',title:'父告警',childAlertCount:1,_hasChild:true,alertLevel:{label:'严重'},attrObj:{custom:'private-value'}},
    {id:'a2',title:'子告警',fromAlertId:'a1',alertLevel:{label:'一般'}}
  ];
  await mount({
    render:page.render, staticRenderFns:page.staticRenderFns, methods:page.methods, computed:page.computed,
    components:{...components, TsTable:load('resources/components/TsTable/TsTable.vue').default, CombineSearcher:box,
      AlertAttrViewer:load(folder+'alert-attr-viewer.vue').default},
    data:{...page.data(),alertData:{theadList,tbodyList},attrList:theadList.map(c=>({name:c.key,kind:'const'})),alertViewData:{label:'运维视图'}}
  });
  const snapshot = await vm.$pageState.getState();
  assert.equal(snapshot.title,'运维视图');
  assert.equal(snapshot.viewMode,'tree');
  const [table] = snapshot.tables;
  assert.equal(table.name,'alert-table');
  assert.deepEqual(table.rows[0].values,['父告警','严重']);
  assert.equal(table.rows[1].parentRowNumber,1);
  assert.doesNotMatch(JSON.stringify(snapshot),/private-value/);
  vm.getSelected(['a2'],[tbodyList[1]]);
  await Vue.nextTick();
  assert.deepEqual((await vm.$pageState.getState()).tables[0].rows,[{rowNumber:2,values:['子告警','一般']}]);
});

// 非只读页面的嵌套表单仍能使用原填写接口，不把表格渲染成额外状态节点。
test('未授权的普通表格透明穿透表单', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  components.TsTable = load('resources/components/TsTable/TsTable.vue').default;
  await mount({
    data:{rows:[{id:0}],columns:[{key:'editor',title:'编辑'},{key:'token',title:'Token'},{key:'action'}],note:'原值',hidden:'private-value'},
    template:`<TsContain><TsTable slot="content" :tbodyList="rows" :theadList="columns" :fixedHeader="false">
      <template #editor><TsFormInput v-model="note" name="note"/></template>
      <template #token><TsFormInput v-model="hidden" name="secretNote"/></template>
      <template #action><TsFormInput v-model="hidden" name="actionNote"/></template>
    </TsTable></TsContain>`
  });
  const api = vm.$pageState;
  const state = await api.getState();
  assert.ok(!flatten(state).some(node => node.type === 'table'));
  assert.doesNotMatch(JSON.stringify(state),/private-value|actionNote|secretNote/);
  const form = flatten(state).find(node => node.type === 'form');
  assert.equal((await api.fillForm(form.name, {note:'新值'})).ok,true);
  assert.equal(vm.note,'新值');
});

// 接入记录沿用原始模板，替换远程查询，不为路由或表格补充任何感知声明。
test('接入记录零配置读取基础列，聊天请求保留路由，排除原始报文和异常', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  Vue.directive('auth', () => {});
  Vue.filter('formatDate', () => '2026-12-18 10:00');
  const origin = load('community-module/alert/pages/alert/alert-origin-manage.vue').default;
  const chat = load('commercial-module/ai/pages/topnav/aichat/ai-page-chat-mixin.js').default;
  const row = {type:'linux',adaptor:'k8s',sourceName:'MQ',time:42,status:'failed',content:'private-content',error:'private-error'};
  await mount({
    render:origin.render, staticRenderFns:origin.staticRenderFns, methods:origin.methods,
    components:{...components, AuditConfig:box, CombineSearcher:load('resources/components/CombineSearcher/CombineSearcher.vue').default,
      TsTable:load('resources/components/TsTable/TsTable.vue').default},
    data:{...origin.data.call(Vue.prototype),alertOriginData:{tbodyList:[row]}}
  });
  const previous = Vue.prototype.$tsrouter.currentRoute;
  const current = {...previous,name:'alert-origin-manage',meta:{title:'接入记录'}};
  Vue.prototype.$tsrouter.currentRoute = current;
  try {
    const ctx = {...chat.data(),...chat.methods,$route:current,$pageState:vm.$pageState,pageAware:true,nlPageAvailable:true,$t:translate};
    const snapshot = await ctx.nlPagePrepareTurn('probe');
    assert.equal(snapshot.name,'alert-origin-manage');
    assert.equal(snapshot.title,'接入记录');
    assert.equal(snapshot.interactionMode,'readonly');
    assert.deepEqual(snapshot.tables[0].rows[0].values,['linux','k8s','MQ','2026-12-18 10:00','page.fail']);
    assert.doesNotMatch(JSON.stringify(snapshot),/private-/);
    assert.equal(ctx._pageTurn,null);
  } finally {
    Vue.prototype.$tsrouter.currentRoute = previous;
  }
});

// 模拟同一页面中的表格、禁用字段和可编辑字段，写入时必须保留真实字段引用。
test('混合页面同时读取表格和表单，只能填写可写字段', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    components:{...components,TsTable:load('resources/components/TsTable/TsTable.vue').default},
    data:{note:'原值',locked:'只读值',rows:[{name:'设备A',status:'正常',token:'private-token',payload:'private-json'}],
      columns:['name','status','token','payload'].map(key=>({key,title:key}))},
    template:`<TsContain><div slot="content">
      <TsFormInput v-model="note"/><TsFormInput v-model="locked" disabled/>
      <TsTable :tbodyList="rows" :theadList="columns"/>
    </div></TsContain>`
  });
  const state = compactPage(await vm.$pageState.getState());
  assert.equal(state.interactionMode,'mixed');
  assert.deepEqual(state.tables[0].rows[0].values,['设备A','正常']);
  const [form] = state.forms;
  assert.equal(form.fields.find(f => f.name === 'locked').value,'只读值');
  assert.equal(form.fields.find(f => f.name === 'locked').writable,false);
  assert.equal((await vm.$pageState.fillForm(form.name,{locked:'越权'})).ok,false);
  assert.equal((await vm.$pageState.fillForm(form.name,{note:'新值'})).ok,true);
  assert.equal(vm.note,'新值');
  assert.equal(vm.locked,'只读值');
});

// 表头不等于数据授权。只给概览提供显示标题，搜索条件不应变成可编辑字段。
test('未知列只提供表头，搜索器只读回显，切换到空白页面仍有真实标题', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    components:{...components,TsTable:load('resources/components/TsTable/TsTable.vue').default,
      CombineSearcher:load('resources/components/CombineSearcher/CombineSearcher.vue').default},
    data:{show:true, rows:[{custom:'private',token:'private'}], cols:[{key:'custom',title:'业务分类'},{key:'token',title:'Token'}]},
    template:`<TsContain>
      <CombineSearcher ref="searcher" slot="topRight" :searchList="[{name:'status',label:'状态'}]"/>
      <TsTable v-if="show" slot="content" :theadList="cols" :tbodyList="rows"/>
    </TsContain>`
  });
  const context = async () => compactPage(await vm.$pageState.getState());
  const overview = await context();
  assert.equal(overview.interactionMode,'overview');
  assert.deepEqual(overview.headers,['业务分类']);
  assert.doesNotMatch(JSON.stringify(overview),/private/);
  vm.show = false;
  assert.equal((await context()).title,'example');
  vm.$refs.searcher.totalText = {status:'已完成',token:'private'};
  const filtered = await context();
  assert.equal(filtered.interactionMode,'readonly');
  assert.equal(filtered.forms[0].fields[0].value,'已完成');
  assert.equal(filtered.forms[0].fields[0].writable,false);
  assert.doesNotMatch(JSON.stringify(filtered),/private/);
});

// 弹窗开启期间只采集顶层表格，关闭后恢复背景表格。
test('活动层表格不与背景页面合并', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    components:{...components,TsTable:load('resources/components/TsTable/TsTable.vue').default},
    data:{show:true,cols:[{key:'name',title:'名称'}],rows:[{name:'background'}],inside:[{name:'foreground'}]},
    template:`<div><TsTable :tbodyList="rows" :theadList="cols"/>
      <TsDialog v-if="show" :isShow="true" :zindex="1500" title="业务">
        <TsTable :tbodyList="inside" :theadList="cols"/>
      </TsDialog></div>`
  });
  const current = async () => compactPage(await vm.$pageState.getState({activeOnly:true}));
  const modal = await current();
  assert.equal(modal.dialogTitle,'业务');
  assert.deepEqual(modal.tables.map(t => t.rows[0].values),[['foreground']]);
  vm.show = false;
  await Vue.nextTick();
  assert.deepEqual((await current()).tables.map(t => t.rows[0].values),[['background']]);
});

// 使用图元管理真实插槽，替代画布和接口，不依赖图元业务配置。
test('图元管理零配置采集四张卡片，只读取标题且不开放控制区', async () => {
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  const source = fs.readFileSync(path.join(src,'commercial-module/alert/pages/alerttopo/alerttopo-widget-manage.vue'),'utf8');
  const rows = ['entity','sub_entity','zone','text'].map((name,i) => ({
    label:['对象','次要对象','区域','文本'][i],name,type:i === 2 ? '布局' : '通用',isActive:1,config:'PRIVATE'
  }));
  await mount({
    components:{...components,TsCard:load('resources/components/TsCard/TsCard.vue').default,CombineSearcher:box,TopoEditor:box},
    data:{searchVal:{},searchConfig:{},loading:false,widgetData:{tbodyList:rows},isShowWidgetEdit:false},
    methods:{getWidgetType: type => type,updatePage() {}},
    template:parse({source}).template.content
  });
  const snapshot = compactPage(await vm.$pageState.getState({activeOnly:true}));
  assert.equal(snapshot.interactionMode,'readonly');
  assert.equal(snapshot.forms,undefined);
  const [cards] = snapshot.tables;
  assert.equal(cards.type,'card');
  assert.equal(cards.includedCount,4);
  rows.forEach(({name,type,label},i) => assert.equal(cards.rows[i].values[0].replace(/\s/g,''),label+'（'+type+'）'+name));
  assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|isActive/);
});

// 不选取未授权的正文、预览、操作区或跨页失效的卡片。
test('卡片按选中范围采集，正文需声明，失效勾选不能扩大范围', async () => {
  await mount({
    components:{...components,TsCard:load('resources/components/TsCard/TsCard.vue').default},
    data:{ids:[2],policy:{},rows:[{id:1,name:'OTHER'},{id:2,name:'CURRENT'}]},
    template:`<TsCard :cardList="rows" :value="ids" canSelect keyName="id" :pageState="policy" firstBtn>
      <template #firstBtn>PRIVATE</template>
      <template #header="{row}">{{row.name}}<span hidden>PRIVATE</span><button>PRIVATE</button></template>
      <template #default>BODY<svg><text>PRIVATE</text></svg></template>
      <template #control>PRIVATE</template>
    </TsCard>`
  });
  const state = () => vm.$pageState.getState({activeOnly:true});
  const first = await state();
  assert.deepEqual(first.tables[0].rows[0].values,['CURRENT']);
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE|OTHER|BODY/);
  vm.policy = {columns:['header','body']};
  assert.deepEqual((await state()).tables[0].rows[0].values,['CURRENT','BODY']);
  vm.ids = [99];
  assert.equal((await state()).status,'staleSelection');
});

// 滚动模式只取已挂载的卡片，不触发加载更多或干扰同页表单。
test('滚动卡片与可写字段共存，刷新后按新列表采集', async () => {
  Vue.component('Scroll',box);
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({
    components:{...components,TsCard:load('resources/components/TsCard/TsCard.vue').default},
    data:{rows:[{name:'OLD'},{name:'token=PRIVATE'}],note:'draft',busy:false},
    template:`<TsContain><div slot="content">
      <TsFormInput v-model="note"/>
      <TsCard pageType="scroll" :cardList="rows" :loading="busy">
        <template #header="{row}">{{row.name}}</template>
      </TsCard>
    </div></TsContain>`
  });
  const read = async () => compactPage(await vm.$pageState.getState({activeOnly:true}));
  const snap = await read();
  assert.equal(snap.interactionMode,'mixed');
  assert.equal(snap.forms[0].fields[0].writable,true);
  assert.deepEqual(snap.tables[0].rows.map(row=>row.values),[['OLD']]);
  vm.busy = true;
  assert.equal((await read()).status,'loading');
  vm.busy = false;
  vm.rows = Array.from({length:51},(_,i)=>({name:'NEW'+i}));
  const next = await read();
  assert.equal(next.tables[0].includedCount,50);
  assert.equal(next.tables[0].truncated,true);
  assert.doesNotMatch(JSON.stringify(next),/OLD|NEW50/);
});

// 使用目录、分组和服务卡片的真实模板，替换首次加载接口。
test('服务目录采集收藏、目录路径、名称、描述、搜索词，并隔离查看更多弹窗', async () => {
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  const catalog = load('views/pages/process/catalog/catalog-overview.vue').default;
  const group = load('views/pages/process/catalog/catalog/ServiceRoute.vue').default;
  Vue.component('Row',box);
  const TsRow = load('resources/components/TsRow/TsRow.vue').default;
  const ServiceRoute = {...group,components:{...group.components,TsRow,Col:box},created() {
    this.serviceChannel = {channelList:this.item.entries};
  }};
  await mount({
    ...catalog,created:undefined,mounted:undefined,beforeDestroy:undefined,watch:{},props:{},
    components:{...components,ServiceRoute,TsRow,Col:box,Cascader:box,Loading:box,NoData:box,
      InputSearcher:load('resources/components/InputSearcher/InputSearcher.vue').default},
    data:{...catalog.data.call(Vue.prototype),searchText:'测试',favoriteData:{channelList:[{name:'常用服务'}]},
      calalogRoute:[{path:['事件'],uuid:'private-id',entries:[{name:'业务系统事件',desc:'<b>示例</b>'},{name:'普通服务'}]},
        {path:['问题','排查'],entries:[{name:'风险排查'}]}]}
  });
  const read = async () => compactPage(await vm.$pageState.getState({activeOnly:true}));
  const snapshot = await read();
  assert.equal(snapshot.interactionMode,'readonly');
  assert.deepEqual(snapshot.tables.map(t=>t.title),['page.collect','事件','问题 / 排查']);
  assert.deepEqual(snapshot.tables[1].rows.map(r=>r.values),[['业务系统事件','示例'],['普通服务','-']]);
  assert.equal(snapshot.forms[0].fields[0].value,'测试');
  assert.equal(snapshot.forms[0].fields[0].writable,false);
  assert.doesNotMatch(JSON.stringify(snapshot),/private-id|<b>/);
  vm.modal = true;
  vm.moreTitle = ['事件'];
  vm.moreList = {channelList:[{name:'弹窗服务'}]};
  await Vue.nextTick();
  const dialog = await read();
  assert.deepEqual(dialog.tables.map(t=>t.rows[0].values),[['弹窗服务']]);
  assert.doesNotMatch(JSON.stringify(dialog),/常用服务|风险排查/);
  vm.modal = false;
  vm.searchText = 'token=PRIVATE';
  vm.loadingShow = true;
  assert.equal((await read()).status,'loading');
  vm.loadingShow = false;
  vm.calalogRoute = [];
  assert.equal((await read()).forms,undefined);
  assert.deepEqual((await read()).tables.map(t=>t.title),['page.collect']);
});

// 验证任意业务模板的标记，静态声明以外的内容不能进入协议。
test('声明式列表只读取可见且授权的字段，并与可写表单共存', async () => {
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  await mount({data:{note:'draft',html:'<div data-page-item><span data-page-field="name">PRIVATE</span></div>'},
    template:`<TsContain><div slot="content">
      <TsFormInput v-model="note"/>
      <div data-page-group>
        <h3 data-page-title>设备</h3>
        <div data-page-item><span data-page-field="name">A</span><span data-page-field="token">PRIVATE</span></div>
        <div data-page-item v-show="false"><span data-page-field="name">PRIVATE</span></div>
        <div data-page-item data-page-ignore><span data-page-field="name">PRIVATE</span></div>
        <div v-html="html"></div>
      </div>
    </div></TsContain>`});
  const snapshot = compactPage(await vm.$pageState.getState());
  assert.equal(snapshot.interactionMode,'mixed');
  assert.equal(snapshot.tables[0].title,'设备');
  assert.deepEqual(snapshot.tables[0].rows,[{rowNumber:1,values:['A']}]);
  assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|token/);
});

test('关联弹窗只读所属图，结构、授权详情和标识分别传递', async () => {
  const rule = {amount: 1000};
  const Canvas = {
    mixins: [load('resources/page-state/mixins/base-state-mixin.js').default],
    template: '<div/>',
    methods: {
      // 模拟已确认配置的嵌套对象。
      nlPageGetSelfState(context) {
        context.nlPageAddGraph(this.pageState.graphId, {
          nodes: [{id: 'N1', name: this.pageState.graphId, details: {rule}}], edges: []
        }, {objectKey: 'private-flow', nodeKeys: ['private-node']});
        return null;
      }
    }
  };
  await mount({
    components: {...components, CanvasTest: Canvas},
    template: `<div><CanvasTest :pageState="{graphId:'first'}"/><CanvasTest :pageState="{graphId:'other'}"/>
      <TsDialog :isShow="true" :pageState="{relatedGraph:'first'}" title="规则">
        <TsFormInput name="draft" value="draft-secret"/>
      </TsDialog></div>`
  });
  const details = new Map();
  const identity = {graphs: [], nodes: new Map()};
  const page = await vm.$pageState.getState({activeOnly: true, details, identity});
  assert.deepEqual(identity.graphs, [['first', 'private-flow']]);
  assert.deepEqual(identity.nodes.get('R1'), [['first', 'private-flow'], 'private-node']);
  assert.doesNotMatch(JSON.stringify(page), /private-flow|private-node/);
  assert.equal(page.interactionMode, 'readonly');
  assert.equal(page.graphs.length, 1);
  assert.equal(page.graphs[0].nodes[0].name, 'first');
  assert.doesNotMatch(JSON.stringify(page), /1000|draft-secret|other/);
  rule.amount = 5000;
  assert.equal(details.get('R1').rule.amount, 1000);
  const next = new Map();
  await vm.$pageState.getState({activeOnly: true, details: next});
  assert.equal(next.get('R1').rule.amount, 5000);
});

// 校验最终的聊天上下文，防止组件自身有状态但没有进入页面投影。
async function readContext() {
  const {compactPage} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');
  const {state, warnings} = await inspectPage({activeOnly: true});
  assert.deepEqual(warnings.filter(item => item.code === 'collect-failed'), []);
  return compactPage(state);
}

test('TsForm 注册的每个控件均提供局部页面状态入口', () => {
  assert.ok(Object.keys(formControls).length);
  for (const [name, component] of Object.entries(formControls)) {
    const options = Vue.extend(component).options;
    assert.equal(options.pageStateProvider, true, name);
    assert.equal(typeof options.methods.nlPageGetState, 'function', name);
  }
});

test('表单树、两种级联和时间选择只传已选名称，重新采集读取最新状态且不可写', async () => {
  const list = [{text:'一级',value:'private-a',children:[{text:'二级',value:'private-b'}]}];
  await mount({
    data: {list, choice:'private-a', range:{timeRange:'1',timeUnit:'week'}, items:[
      {name:'category', type:'cascade', label:'分类', value:['private-b'], dataList:cloneDeep(list), readonly:true},
      {name:'path', type:'cascader', label:'路径', value:['private-a','private-b'], dataList:cloneDeep(list), readonly:true}
    ]},
    template:`<TsContain><div slot="content">
      <TsForm ref="details" :item-list="items"/>
      <TsFormTree readonly v-model="choice" :dataList="list" :pageState="{writable:true, includeValue:true}"/>
      <TimeSelect readonly v-model="range"/>
      <TimeSelect readonly :value="range"/>
      <TsQuartz name="schedule" showType="read" value="0 0 1 * * ?"/>
      <TsFormTree readonly name="password" :value="choice" :dataList="[{text:'private-label', value:choice}]"/>
    </div></TsContain>`
  });
  await Vue.nextTick();
  const context = await readContext();
  const fields = context.forms.flatMap(form => form.fields);
  const values = Object.fromEntries(fields.map(field => [field.name,field.displayValue || field.value]));
  assert.deepEqual(values.category,['一级 / 二级']);
  assert.equal(values.path,'一级 / 二级');
  assert.equal(values.choice,'一级');
  assert.equal(values.range,'page.lastweek');
  assert.equal(values.timeselect,'page.lastweek');
  assert.ok(values.schedule);
  assert.ok(fields.every(field => !field.writable && !field.capabilities.setValue));
  assert.doesNotMatch(JSON.stringify(context),/private-/);
  const form = context.forms.find(item => item.fields.some(f => f.name === 'choice'));
  assert.equal((await vm.$pageState.fillForm(form.name,{choice:'private-b'})).ok,false);
  assert.equal(vm.choice,'private-a');
  vm.range = {timeRange:'1',timeUnit:'day'};
  assert.equal((await readContext()).forms.flatMap(item => item.fields).find(f => f.name === 'range').displayValue,'page.lastday');
});

test('简表只读展示列与插槽，排除敏感列、操作和隐藏数据', async () => {
  await mount({
    components:{...components,TsSimpleTable:load('resources/components/TsSimpleTable/index.vue').default},
    data:{rows:[{uuid:'private-key',name:'任务',status:'private-code',token:'private-token'}]},
    template:`<TsContain><TsSimpleTable slot="content" :tbodyList="rows" :theadList="[{key:'name'},{key:'status'},{key:'token'},{key:'action'}]">
      <template #status>完成<span v-show="false">private-hidden</span></template>
      <template #action>private-action</template>
    </TsSimpleTable></TsContain>`
  });
  const page = await readContext();
  assert.equal(page.interactionMode,'readonly');
  assert.deepEqual(page.tables[0].rows[0].values,['任务','完成']);
  assert.doesNotMatch(JSON.stringify(page),/private-/);
});

test('两种拖动树只读已展开的节点标题，保留父子行号并隔离操作区', async () => {
  // 将递归异步组件替换为同一文件的同步加载，保留真实模板和插槽。
  const trees = {};
  for (const name of ['TsTree','TsDragTreeTable']) {
    const dir = 'resources/components/' + name + '/';
    const nodes = load(dir + 'NodeList.vue').default;
    nodes.components.NodeList = nodes;
    trees[name] = {...load(dir + name + '.vue').default, components:{NodeList:nodes}};
  }
  await mount({
    components:{...components,...trees},
    data:{items:[{name:'根节点',id:'private-id',expand:true,children:[{name:'子节点',id:'private-child',isLeaf:true,children:[]}]}]},
    template:`<TsContain><div slot="content">
      <TsTree :nodeList="items" :treeDepth="2"><template #right>private-action</template></TsTree>
      <TsDragTreeTable :tbodyList="items" :treeDepth="2" :theadList="[{key:'name', title:'名称'}]"/>
    </div></TsContain>`
  });
  const page = await readContext();
  assert.equal(page.tables.length,2);
  for (const table of page.tables) {
    assert.deepEqual(table.rows.map(row=>row.values[0]),['根节点','子节点']);
    assert.equal(table.rows[1].parentRowNumber,1);
    assert.equal(table.rows[0].expanded,true);
  }
  assert.doesNotMatch(JSON.stringify(page),/private-/);
  vm.items[0].expand = false;
  const next = await readContext();
  assert.deepEqual(next.tables.map(t=>t.loadedCount),[1,1]);
  assert.doesNotMatch(JSON.stringify(next),/子节点/);
});

test('步骤只读标题与展开状态，展开正文仍支持原有表单，收起后不再采集', async () => {
  await mount({
    components:{...components,TsStepList:load('resources/components/TsStepList/TsStepList.vue').default},
    data:{active:1, note:'原值'},
    template:`<TsContain><TsStepList slot="content" v-model="active" :itemList="[{id:1}]">
      <template #header>登记</template><template #actions>private-command</template>
      <template #content><TsFormInput v-model="note"/></template>
    </TsStepList></TsContain>`
  });
  const first = await readContext();
  assert.deepEqual(first.tables[0].rows[0],{rowNumber:1,values:['登记'],expanded:true});
  assert.doesNotMatch(JSON.stringify(first),/private-command/);
  assert.equal(first.forms[0].fields[0].value,'原值');
  vm.active = null;
  const next = await readContext();
  assert.equal(next.tables[0].rows[0].expanded,false);
  assert.equal(next.forms,undefined);
});

test('列表高亮不扩大范围，资源树和 zTree 只读取渲染出的标题与父行号', async () => {
  const {ZtreeStateMixin, ResourceTreeStateMixin} = load('resources/page-state/mixins/display-list-state-mixin.js');
  await mount({
    components:{
      ...components,
      TsUlList:load('resources/components/TsUlList/TsUlList.vue').default,
      ZtreeView:{mixins:[ZtreeStateMixin],template:`<ul><li treenode><a class="curSelectedNode"><span class="node_name">区域</span></a>
        <ul><li treenode><a><span class="node_name">子项</span></a></li></ul>
        <ul hidden><li treenode><a><span class="node_name">private-hidden</span></a></li></ul></li></ul>`},
      ResourceView:{mixins:[ResourceTreeStateMixin],template:`<div><div class="common-resource-type-tree-main">
        <ul class="ivu-tree-children"><li><span class="ivu-tree-title ivu-tree-title-selected">设备</span></li></ul>
      </div></div>`}
    },
    data:{list:[{id:'private-id',name:'分组'},{id:2,name:'13712345678'}], loading:false},
    template:`<TsContain><div slot="content">
      <TsUlList :dataList="list" value="private-id"/>
      <ZtreeView :pageState="{loading}"/><ResourceView/><ResourceView :pageState="{columns:[]}"/>
    </div></TsContain>`
  });
  const page = await readContext();
  assert.deepEqual(page.tables.map(t => t.rows[0].values),[['分组','page.yes'],['区域','page.yes'],['设备','page.yes']]);
  assert.equal(page.tables[1].rows[1].parentRowNumber,1);
  assert.doesNotMatch(JSON.stringify(page),/private-|13712345678/);
  vm.loading = true;
  assert.equal((await readContext()).status,'loading');
});

test('状态、面包屑、工单查询标签、引用计数和选择器只传显示值，排除隐藏内容与重复表格标签', async () => {
  await mount({
    components:{
      ...components,
      CommonStatus:load('resources/components/Status/CommonStatus.vue').default,
      TsBreadcrumb:load('resources/components/TsBreadcrumb/TsBreadcrumb.vue').default,
      ConditionViewer:load('resources/components/ProcessTaskSearcher/condition-viewer.vue').default,
      ReferenceSelect:load('resources/components/ReferenceSelect/ReferenceSelect.vue').default,
      PoptipSelect:load('resources/components/PoptipSelect/PoptipSelect.vue').default,
      TsSimpleTable:load('resources/components/TsSimpleTable/index.vue').default,
      DebounceSearch:load('resources/components/TsBebouchSearch/TsBebouchSearch.vue').default
    },
    template:`<TsContain><div slot="content">
      <CommonStatus statusName="已完成"/><CommonStatus statusName="private-hidden" v-show="false"/>
      <TsBreadcrumb :pathList="[{text:'父级',path:'private-url'},{text:'子级'}]"/>
      <ConditionViewer :conditionList="[{}]" :workcenterConditionData="{conditionGroupList:[{conditionList:[{label:'类型',text:'事件',value:'private-id'}]}]}"/>
      <ReferenceSelect title="关联" :referenceCount="2"/>
      <PoptipSelect name="choice" value="private-key" :list="[{text:'项目',value:'private-key'}]" disabled/>
      <DebounceSearch ref="search"/>
      <TsSimpleTable :tbodyList="[{}]" :theadList="[{key:'status'}]"><template #status><CommonStatus statusName="进行中"/></template></TsSimpleTable>
    </div></TsContain>`
  });
  const input = document.createElement('input');
  input.value = '关键字';
  vm.$refs.search.$el.appendChild(input);
  const page = await readContext();
  assert.equal(page.interactionMode,'readonly');
  const fields = page.forms.flatMap(form => form.fields);
  const values = Object.fromEntries(fields.map(f=>[f.name,f.displayValue || f.value]));
  assert.deepEqual(values,{choice:'项目',status:'已完成',path:'父级 / 子级',conditions:'类型：事件',references:'关联 2',keyword:'关键字'});
  assert.deepEqual(page.tables[0].rows[0].values,['进行中']);
  assert.doesNotMatch(JSON.stringify(page),/private-/);
  assert.equal(vm.$refs.search.timeout,null);
  input.hidden = true;
  assert.doesNotMatch(JSON.stringify(await readContext()),/关键字/);
});

test('编辑器默认只描述填写状态，正文须明确授权，富文本不发送 HTML、隐藏内容或凭据', async () => {
  global.BASELANGUAGES = 'zh';
  global.BASEURLPREFIX = '';
  const mixins = load('resources/page-state/mixins/form/display-field-state-mixin.js');
  let reads = 0;
  // 使用第三方编辑器的展示替身，验证授权前不会调用正文读取方法。
  const editor = mixin => ({
    mixins:[mixin], props:['value'], data() { return {currentValue:this.value, valueLocal:this.value}; },
    methods:{getMarkdown() { reads++; return this.value; }},
    template:'<div><div class="ck-editor__editable"><b>摘要</b><i hidden>private-hidden</i></div></div>'
  });
  await mount({
    components:{...components, MdView:editor(mixins.MarkdownStateMixin), CodeView:editor(mixins.MonacoStateMixin),
      DslView:editor(mixins.DslStateMixin)},
    data:{allow:false},
    template:`<TsContain><div slot="content">
      <MdView name="note" value="标题" :pageState="{includeValue:allow}"/>
      <CodeView name="script" value="private-code"/>
      <CodeView name="example" value="return true" :pageState="{includeValue:true,writable:true}"/>
      <TsCkeditor readonly name="rich" value="&lt;b&gt;摘要&lt;/b&gt;&lt;i hidden&gt;private-html&lt;/i&gt;" :pageState="{includeValue:true}"/>
      <DslView name="query" value="password=private-value" :pageState="{includeValue:true}"/>
      <MdView name="other" value="private-data" :pageState="{includeValue:true,sensitive:true}"/>
    </div></TsContain>`
  });
  const initial = await readContext();
  assert.doesNotMatch(JSON.stringify(initial),/private-|标题/);
  assert.equal(reads,0);
  vm.allow = true;
  const page = await readContext();
  const fields = page.forms[0].fields;
  assert.equal(reads,1);
  assert.equal(fields.find(f=>f.name === 'note').displayValue,'标题');
  assert.equal(fields.find(f=>f.name === 'script').filled,true);
  assert.equal(fields.find(f=>f.name === 'example').displayValue,'return true');
  assert.equal(fields.find(f=>f.name === 'rich').displayValue,'摘要');
  assert.ok(fields.every(f=>!f.writable));
  assert.doesNotMatch(JSON.stringify(page),/private-|<b>/);
});

test('严格只读容器只采集明确授权的列表，过滤敏感分支并共享整页行数预算', async () => {
  const TsStepList = load('resources/components/TsStepList/TsStepList.vue').default;
  const items = Array.from({length:52}, (_, id) => ({id, name:'步骤' + id}));
  await mount({
    components:{...components, TsStepList},
    data:{items},
    template:`<TsContain :pageState="{mode:'readonly'}"><div slot="content">
      <TsStepList :itemList="items"><template #header>private-other</template></TsStepList>
      <TsStepList :itemList="items" :pageState="{readable:true, columns:['title']}">
        <template #header="{item}">{{ item.name }}<span data-page-ignore>private-hidden</span></template>
      </TsStepList>
      <TsFormInput name="note" value="private-note"/>
    </div></TsContain>`
  });
  const page = await readContext();
  assert.equal(page.tables.length,1);
  const [table] = page.tables;
  assert.equal(table.loadedCount,52);
  assert.equal(table.includedCount,50);
  assert.equal(table.truncated,true);
  assert.equal(table.rows[49].values[0],'步骤49');
  assert.doesNotMatch(JSON.stringify(page),/private-|步骤50/);
});

const widgetPath = 'views/pages/dashboard/widget/';
const {WIDGETS} = load(widgetPath + 'widget-list.js');
const {getProvider} = load(widgetPath + 'page-state/providers/index.js');
const {compactPage: compactDashboard} = load('commercial-module/ai/pages/topnav/aichat/ai-page-tools.js');

// 从真实注册表装配编辑画布，只替换计时器和外部数据服务。
async function mountDashboard(type, override = {}, component, automatic = false) {
  const requests = [];
  global.localStorage = {};
  Object.assign(Vue.prototype.$utils, {setUuid: () => 'private-mount', isValidDateTime: () => false, isValidTimeString: () => false});
  Vue.prototype.$api = {framework: {datawarehouse: {searchData() {
    return new Promise(resolve => requests.push(resolve));
  }}}};
  const definition = WIDGETS.find(item => item.type === type);
  const widget = {
    uuid: 'PRIVATE-WIDGET', name: '趋势', type, x: 1, y: 2, w: 6, h: 4, _selected: true,
    config: cloneDeep(definition.config), dataType: 'dynamic', datasourceId: 45,
    fields: (definition.fields || []).map((field, i) => ({name: field.name, datasourceField: i + 1})),
    conditionList: [{id: 3, inputType: 'timeselect', value: {timeRange: 30, timeUnit: 'day'}}], ...override
  };
  const Chart = component || load(widgetPath + 'charts/original/' + type + '-widget.vue').default;
  const DashboardWidget = {
    ...load(widgetPath + 'dashboard-widget.vue').default,
    components: {[type + 'widget']: Chart},
    mounted() { this.resizeWidget({delay: 0}); }
  };
  await mount({
    components: {...components, DashboardWidget},
    data: {widget, definition, dialog: false, automatic, policy: {}},
    template: `<TsContain :pageState="automatic ? {} : {mode:'readonly',chartScope:{editing:true,count:1,objectKey:'PRIVATE-DASH'}}">
      <div slot="content"><DashboardWidget ref="box" mode="read" :widget="widget" :widgetComponent="definition" :pageState="automatic ? policy : {order:0}"/>
      <TsFormInput name="outside" value="PRIVATE-RIGHT"/>
      <TsDialog v-if="dialog" :isShow="true" :zindex="1600" title="modal"/></div></TsContain>`
  });
  await Vue.nextTick();
  await Vue.nextTick();
  assert.deepEqual(errors.splice(0), []);
  return requests;
}

// 每次独立提问，模拟由聊天请求持有明细映射。
async function dashboardRequest() {
  const details = new Map();
  const identity = {graphs: [], nodes: new Map()};
  const state = await vm.$pageState.getState({activeOnly: true, details, identity});
  return {page: compactDashboard(state, details, identity), details, identity};
}

// 同一分类返回两条，验证聚合只由渲染路径执行一次。
async function deliver(resolve, amount) {
  resolve({Return: {
    theadList: [{key: 'field_1', name: 'day', title: '日期'}, {key: 'field_2', name: 'total', title: '数量'}, {key: 'field_3', name: 'token', title: '凭证'}],
    tbodyList: [amount, 1].map(n => ({field_1: 'Monday', field_2: n, field_3: 'PRIVATE-VALUE'}))
  }});
  await new Promise(done => setImmediate(done));
  await Vue.nextTick();
}

test('仪表板采集只读画布，隔离未完成查询、倒序返回、隐藏面板和已冻结的明细', async () => {
  const pending = await mountDashboard('line');
  assert.equal((await dashboardRequest()).page.charts[0].status, 'loading');
  await deliver(pending.shift(), 10);
  const first = await dashboardRequest();
  assert.deepEqual(errors.splice(0), []);
  assert.equal(first.page.charts[0].status, 'ready', JSON.stringify(first.page));
  assert.equal(first.page.interactionMode, 'readonly');
  assert.equal(first.page.forms, undefined);
  assert.equal(first.page.charts[0].selected, true);
  assert.deepEqual(first.details.get('C1').rows, [['Monday', 11]]);
  assert.deepEqual((await dashboardRequest()).details, first.details);
  assert.doesNotMatch(JSON.stringify([first.page, [...first.details]]), /PRIVATE/);
  assert.equal(first.identity.chartOwner, 'PRIVATE-DASH');
  vm.widget.x = 3;
  const position = await dashboardRequest();
  assert.equal(position.page.charts[0].grid.x, 3);
  assert.equal(position.page.charts[0].status, 'ready');
  assert.equal(pending.length, 0);
  vm.widget.conditionList[0].value.timeRange = 7;
  const loading = await dashboardRequest();
  assert.equal(loading.details.size, 0);
  assert.deepEqual(loading.page.charts[0].config.filters, ['last 7 day']);
  assert.equal(loading.page.charts[0].summary, undefined);
  vm.widget.conditionList[0].value.timeRange = 1;
  await Vue.nextTick();
  assert.equal(pending.length, 2);
  await deliver(pending[1], 30);
  assert.deepEqual((await dashboardRequest()).details.get('C1').rows, [['Monday', 31]]);
  await deliver(pending[0], 99);
  const late = await dashboardRequest();
  assert.equal(late.page.charts[0].status, 'refreshing');
  assert.equal(late.details.size, 0);
  assert.deepEqual(first.details.get('C1').rows, [['Monday', 11]]);
  vm.dialog = true;
  const modal = await dashboardRequest();
  assert.equal(modal.page.charts, undefined);
  assert.equal(modal.details.size, 0);
});

test('仪表板注册表中的每个组件都有明确策略，随机示例不能出现在摘要和明细中', async () => {
  assert.equal(WIDGETS.length, 27);
  for (const definition of WIDGETS) assert.equal(typeof getProvider(definition), 'function', definition.type);
  assert.equal(getProvider({type: 'unknown'}), undefined);
  const pending = await mountDashboard('pie', {datasourceId: null});
  const {page, details} = await dashboardRequest();
  assert.equal(page.charts[0].status, 'sample');
  assert.equal(page.charts[0].summary, undefined);
  assert.equal(details.size, 0);
  assert.equal(pending.length, 0);
});

test('静态数字组件保留零值，未保存的编辑在下次提问时生效', async () => {
  await mountDashboard('number', {dataType: 'static', fields: [{name: 'number', value: 0}]});
  assert.deepEqual((await dashboardRequest()).details.get('C1').rows, [[null, 0]]);
  vm.widget.fields[0].value = 12;
  assert.deepEqual((await dashboardRequest()).details.get('C1').rows, [[null, 12]]);
});

test('仪表板表格仅展示安全数据列，表头内部标识和敏感字段不进入模型', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  const Table = {
    ...load(widgetPath + 'charts/original/table-widget.vue').default,
    components: {TsTable: load('resources/components/TsTable/TsTable.vue').default}
  };
  const requests = await mountDashboard('table', {}, Table);
  await deliver(requests[0], 12);
  const {page, details} = await dashboardRequest();
  assert.equal(page.charts[0].status, 'ready');
  assert.equal(page.tables, undefined);
  assert.deepEqual(details.get('C1').columns, ['日期', '数量']);
  assert.equal(details.get('C1').rows.length, 2);
  assert.doesNotMatch(JSON.stringify([...details]), /PRIVATE|token|凭证|field_/);
});

test('仪表板自定义模板递归读取声明和选中项，排除敏感控件且不会重复输出', async () => {
  global.GLOBAL_TABLESTRYLE = '';
  const Custom = {
    extends: load(widgetPath + 'charts/widget-base.js').WidgetBase,
    components: {...components, TsTable: load('resources/components/TsTable/TsTable.vue').default},
    template: `<div>
      <TsTable :theadList="[{key:'name',title:'名称'}]" :tbodyList="[{name:'展示名称'}]"/>
      <TsFormSelect name="period" :dataList="[{text:'近七天',value:'PRIVATE-ID'}]" value="PRIVATE-ID"/>
      <TsFormInput name="password" value="PRIVATE-PASSWORD"/>
      <div v-show="false"><TsFormInput name="no" value="PRIVATE-HIDDEN"/></div>
      <div data-page-group="状态"><div data-page-item>
        <span data-page-field="ratio" data-page-label="达标率">98%</span>
        <span data-page-field="password">PRIVATE-PASSWORD</span>
      </div></div>
    </div>`
  };
  const requests = await mountDashboard('custom', {}, Custom);
  await deliver(requests[0], 8);
  const {page, details} = await dashboardRequest();
  const snapshot = JSON.stringify([page, [...details]]);
  for (const text of ['展示名称', '近七天', '98%']) assert.equal(snapshot.split(text).length, 2, snapshot);
  assert.doesNotMatch(snapshot, /PRIVATE|writable|field_|Monday/);
  assert.equal(page.interactionMode, 'readonly');
  assert.equal(page.forms, undefined);
  assert.equal(page.tables, undefined);
  vm.widget.conditionList[0].value.timeRange = 7;
  assert.equal((await dashboardRequest()).details.size, 0);
});

test('仪表板组合图排除渲染补点，保留实际零值，不重算有副作用的聚合', () => {
  const data = [{type: 'column', xField: 'A', yField: 0}, {type: 'line', seriesField: 'S', xField: 'B', yField: 3}];
  const series = [[data[0]], [data[1], {...data[1], xField: 'A', yField: 0}]];
  const fields = ['type', 'xField', 'yField', 'seriesField'].map(key => ({key, label: key, allowed: true}));
  const chart = {data, plot: {chart: {}, options: {data: series}}, get finalData() { throw Error('不得重算'); }};
  const {groups} = getProvider({type: 'columnline'})({chart, fields});
  assert.deepEqual(groups.flatMap(group => group.rows), [['column', 'A', 0, null], ['line', 'B', 3, 'S']]);
});

test('仪表板分片按完整行截断，保留所有组件摘要和同页流程图引用', () => {
  const {projectCharts} = load('resources/page-state/chart-state.js');
  const details = new Map([['R1', {rule: 'rule'}]]);
  const identity = {graphs: [['flow']], nodes: new Map([['R1', 'node']])};
  const rows = Array.from({length: 365}, (_, n) => [n, '中'.repeat(300)]);
  const region = {chartScopes: [{objectKey: 'dashboard', count: 12}], charts: Array.from({length: 12}, (_, i) => ({
    owner: 'dashboard', base: {type: 'line', title: '趋势' + i}, order: i, key: 'w' + i,
    collect: () => ({status: 'ready', groups: [{columns: ['day', 'value'], rows}]})
  }))};
  const page = projectCharts(region, region, details, identity);
  const payload = compactDashboard(page, details, identity);
  const size = value => Buffer.byteLength(JSON.stringify(value));
  assert.equal(payload.charts.length, 12);
  assert.ok(payload.charts[0].parts.length > 1);
  assert.equal(payload.charts[0].summary.includedCount, 365);
  assert.equal(payload.charts[11].truncated, true);
  assert.ok(size(payload) <= 32768);
  assert.ok(size(Object.fromEntries(details)) <= 1024 * 1024);
  assert.deepEqual([...details.keys()], [...identity.nodes.keys()]);
  assert.ok(details.has('R1'));
  for (const chart of payload.charts) {
    let end = 0;
    for (const {ref, from, to} of chart.parts || []) {
      assert.equal(from, end + 1);
      const part = details.get(ref);
      assert.ok(size(part) <= 30 * 1024);
      assert.deepEqual(part.rows, rows.slice(end, to));
      end = to;
    }
    assert.equal(chart.summary.includedCount, end);
  }
});

test('真实编辑页只读取已放置的组件，空画布不读取左侧组件库', async () => {
  global.localStorage = {};
  Vue.prototype.$hasBack = () => false;
  Vue.prototype.$utils.setUuid = () => 'private-draft';
  route.params = {};
  for (const name of ['Layout', 'Sider', 'Content']) Vue.component(name, box);
  const editor = load('views/pages/dashboard/dashboard-edit.vue').default;
  const DashboardWidget = {
    ...load(widgetPath + 'dashboard-widget.vue').default,
    components: {numberwidget: load(widgetPath + 'charts/original/number-widget.vue').default},
    mounted() { this.resizeWidget({delay: 0}); }
  };
  await mount({...editor, components: {
    ...components, DashboardWidget, GridLayout: box, GridItem: box, DashboardConfig: box,
    Panel: box, Collapse: box, Col: box, TsRow: box, LayoutConfig: box, DataConfig: box, WidgetConfig: box
  }});
  const empty = await dashboardRequest();
  assert.equal(empty.page.charts, undefined);
  assert.equal(empty.page.description, 'page.nodata');
  vm.dashboard.name = '业务概览';
  vm.dashboard.widgetList.push({
    name: '数量', type: 'number', uuid: 'PRIVATE-ID', i: 1, x: 1, y: 1, w: 3, h: 4,
    dataType: 'static', fields: [{name: 'number', value: 50}], config: {}
  });
  await Vue.nextTick();
  await Vue.nextTick();
  const {page, details} = await dashboardRequest();
  assert.equal(page.charts.length, 1);
  assert.equal(page.title, '业务概览');
  assert.equal(page.viewMode, 'grid-12');
  assert.equal(page.charts[0].type, 'number');
  assert.deepEqual(details.get('C1').rows, [[null, 50]]);
  assert.equal(page.forms, undefined);
  assert.doesNotMatch(JSON.stringify(page), /PRIVATE|private-draft/);
});

test('统计按展示范围和系列计算，只有明确日期才提供最新值，饼图按可见扇区求占比', () => {
  const fields = (...keys) => keys.map(key => ({key, label: key, allowed: true}));
  const data = [
    {seriesField: 'A', xField: '2026-12-02', yField: 0},
    {seriesField: 'A', xField: '2026-12-01', yField: 12},
    {seriesField: 'B', xField: 'other', yField: 1}
  ];
  const chart = {plot: {chart: {}, options: {data}}};
  const result = getProvider({type: 'mline'})({chart, fields: fields('xField', 'yField', 'seriesField')});
  assert.match(result.stats[0], /n=2 min=0 max=12 2026-12-01 ~ 2026-12-02 latest=0/);
  assert.doesNotMatch(result.stats[1], /latest/);
  const slices = [{angleField: 1, colorField: 'A'}, {angleField: 3, colorField: 'B'}];
  chart.plot.chart = {getOptions: () => ({filters: {colorField: true}}), getData: () => slices};
  const pie = getProvider({type: 'pie'})({chart, fields: fields('angleField', 'colorField')});
  assert.deepEqual(pie.groups[0].rows, [[1, 'A', 25], [3, 'B', 75]]);
  assert.equal(slices[0].angleField, 1);
});


test('普通展示页先加载再开启感知，图表与独立表单并存且不再取数', async () => {
  const pending = await mountDashboard('line', {}, null, true);
  await deliver(pending.shift(), 10);
  const first = await dashboardRequest();
  assert.equal(first.page.charts?.[0].status, 'ready');
  assert.deepEqual(first.details.get('C1').rows, [['Monday', 11]]);
  assert.equal(first.page.interactionMode, 'mixed');
  assert.equal(first.page.forms[0].fields[0].name, 'outside');
  assert.equal(first.page.forms[0].fields[0].writable, true);
  assert.deepEqual((await dashboardRequest()).identity, first.identity);
  vm.policy = {readable: false};
  assert.equal((await dashboardRequest()).page.charts, undefined);
  assert.equal(pending.length, 0);
});

// 挂载实际详情入口，分别控制仪表板和项目参数的响应顺序。
async function mountDetail(rdm) {
  Object.assign(Vue.prototype.$utils, {isValidDateTime: () => false, isValidTimeString: () => false});
  global.localStorage = {};
  Vue.prototype.$hasBack = () => false;
  Vue.prototype.$AuthUtils = {hasRole: () => false};
  const calls = [];
  const boards = [];
  const apps = [];
  const query = () => new Promise(resolve => boards.push(resolve));
  Vue.prototype.$api = {
    dashboard: {dashboard: {getDashboard: query}},
    rdm: {dashboard: {getDashboardById: query}, project: {
      getProjectById: async() => ({Return: {}}),
      getAppByProjectId: () => new Promise(resolve => apps.push(resolve))
    }},
    framework: {datawarehouse: {searchData(params) {
      return new Promise(resolve => calls.push({params, resolve}));
    }}}
  };
  route.params = {projectId: 11, appId: 22, id: 33};
  const detail = load((rdm ? 'community-module/rdm/pages/project/viewtab/' : 'views/pages/') + 'dashboard/dashboard-detail.vue').default;
  const DashboardWidget = {
    ...load(widgetPath + 'dashboard-widget.vue').default,
    components: {numberwidget: load(widgetPath + 'charts/original/number-widget.vue').default},
    mounted() { this.resizeWidget({delay: 0}); }
  };
  await mount({...detail, components: {...components, ...detail.components, DashboardWidget}});
  const board = (id, name) => ({Status: 'OK', Return: {id, name, widgetList: [{
    uuid: 'PRIVATE-ID', name: '数量', type: 'number', i: 1, x: 0, y: 1, w: 3, h: 4, config: {},
    dataType: 'dynamic', datasourceId: 21, fields: [{name: 'text', datasourceField: 1}, {name: 'number', datasourceField: 2}],
    conditionList: [{id: 1, inputType: 'text', value: 'PRIVATE-FILTER'}]
  }]}});
  await new Promise(resolve => setImmediate(resolve));
  return {calls, boards, apps, board};
}

test('系统详情拒绝旧响应，首次提问读取已加载数据，失败不回退旧画布', async () => {
  const {boards, calls, board} = await mountDetail(false);
  assert.equal((await dashboardRequest()).page.status, 'loading');
  vm.id = 44;
  vm.getDashboardById();
  boards[1](board(44, '本周统计'));
  await new Promise(resolve => setImmediate(resolve));
  boards[0](board(33, '旧画布'));
  await deliver(calls[0].resolve, 0);
  const {page, details, identity} = await dashboardRequest();
  assert.equal(identity.chartOwner, 44);
  assert.equal(page.title, '本周统计');
  assert.equal(page.interactionMode, 'readonly');
  assert.equal(page.charts[0].status, 'ready');
  assert.deepEqual(details.get('C1').rows[0], ['Monday', 0]);
  assert.doesNotMatch(JSON.stringify([page, [...details]]), /PRIVATE|旧画布/);
  assert.equal(calls.length, 1);
  const failed = vm.getDashboardById();
  boards[2]({Status: 'ERROR'});
  await failed;
  assert.equal((await dashboardRequest()).page.status, 'unavailable');
  const empty = vm.getDashboardById();
  boards[3]({Status: 'OK', Return: {id: 44, name: '空白', widgetList: []}});
  await empty;
  assert.equal((await dashboardRequest()).page.description, 'page.nodata');
});

test('RDM 项目参数缺失或请求失败时不使用无范围的数据，不再提示加载中', async () => {
  for (const rejected of [true, false]) {
    const {boards, apps, calls, board} = await mountDetail(true);
    boards[0](board(33, '项目统计'));
    const failure = new Error('项目参数加载失败');
    apps[0](rejected ? Promise.reject(failure) : {});
    await new Promise(resolve => setImmediate(resolve));
    if (rejected) assert.equal(errors.pop(), failure);
    const {page, details} = await dashboardRequest();
    assert.equal(page.status, 'unavailable');
    assert.equal(details.size, 0);
    assert.equal(calls.length, 0);
    vm.$destroy();
  }
});

for (const boardFirst of [true, false]) {
  test('RDM 详情两组参数就绪才取数，项目身份隔离，仪表板先返回=' + boardFirst, async () => {
    const {boards, apps, calls, board} = await mountDetail(true);
    const replies = [
      () => boards[0](board(33, '项目统计')),
      () => apps[0]({Return: [{type: 'task', id: 77, capabilities: ['WORK_ITEM']}]})
    ];
    if (!boardFirst) replies.reverse();
    replies[0]();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 0);
    assert.equal((await dashboardRequest()).page.status, 'loading');
    replies[1]();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].params.conditionList[0].presetData.taskId, 77);
    await deliver(calls[0].resolve, 9);
    const first = await dashboardRequest();
    assert.equal(first.page.charts[0].status, 'ready');
    assert.equal(first.identity.chartOwner, '11/22/33');
    assert.doesNotMatch(JSON.stringify([first.page, [...first.details]]), /PRIVATE|taskId|projectId/);
    vm.projectId = 55;
    assert.equal((await dashboardRequest()).page.status, 'unavailable');
    assert.equal(calls.length, 1);
  });
}

test('展示配置仅采集安全周期和唯一授权的筛选显示名，拒绝覆盖禁读项', async () => {
  const pending = await mountDashboard('line', {
    conditionList: [
      {id: 1, inputType: 'timeselect', value: {timeRange: 7, timeUnit: 'day'}},
      {id: 2, inputType: 'text', value: 'PRIVATE-TEXT'},
      {id: 3, inputType: 'text', value: 'PRIVATE-SECRET'}
    ],
    sortList: [{fieldId: 2, type: 'DESC'}], limit: 15,
    chartPolicy: {filters: {fake: {readable: true, displayOnly: true, fieldId: 2, label: '团队', displayValue: '自授权'}}}
  }, null, true);
  await deliver(pending.shift(), 2);
  const first = await dashboardRequest();
  const config = first.page.charts[0].config;
  assert.deepEqual(config.filters, ['日期 last 7 day']);
  assert.deepEqual(config.sort, ['数量 DESC']);
  assert.equal(config.limit, 15);
  const team = {readable: true, displayOnly: true, fieldId: 2, label: '团队', displayValue: '平台组'};
  vm.policy = {chartPolicy: {filters: {team, secret: {...team, fieldId: 3, displayValue: '敏感内容'}}}};
  const second = await dashboardRequest();
  assert.deepEqual(second.page.charts[0].config.filters, ['日期 last 7 day', '团队 = 平台组']);
  assert.doesNotMatch(JSON.stringify([second.page.charts, [...second.details]]), /PRIVATE|敏感内容|自授权/);
  for (const displayValue of ['user#PRIVATE', 'https://example.test/?key=PRIVATE', ' 1234 ', ' ' + 'a'.repeat(32)]) {
    vm.policy = {chartPolicy: {filters: {team: {...team, displayValue}}}};
    assert.deepEqual((await dashboardRequest()).page.charts[0].config.filters, config.filters);
  }
  vm.policy = {chartPolicy: {filters: {team, ambiguous: team}}};
  assert.deepEqual((await dashboardRequest()).page.charts[0].config.filters, config.filters);
  vm.$refs.box.$refs.chart.tableData.theadList[1].pageState = {readable: false};
  const denied = await dashboardRequest();
  assert.equal(denied.details.size, 0);
  assert.equal(denied.page.charts[0].summary, undefined);
  assert.equal(pending.length, 0);
});

test('同页多画布按网格排序，重复或缺失主键不开放歧义明细', () => {
  const {projectCharts} = load('resources/page-state/chart-state.js');
  const identity = {nodes: new Map()};
  const details = new Map();
  const charts = [['a', 'x', 4], ['b', 'x', 1], ['a', 'x', 0], ['b', null, 3]].map(([owner, key, y]) => ({
    owner, key, base: {grid: {y}}, collect: () => ({status: 'ready', groups: [{columns: ['值'], rows: [[y]]}]})
  }));
  const page = projectCharts({charts}, {}, details, identity);
  assert.deepEqual(page.charts.map(chart => chart.grid.y), [0, 1, 3, 4]);
  assert.deepEqual(page.charts.map(chart => chart.summary.includedCount), [0, 1, 0, 0]);
  assert.deepEqual(identity.nodes.get('C1'), ['charts', 'b', 'x', 0, 0]);
  assert.equal(details.size, 1);
});
