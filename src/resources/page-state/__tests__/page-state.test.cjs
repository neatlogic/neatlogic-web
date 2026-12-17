process.env.NODE_ENV = 'development';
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
  isSame: isEqual, deepClone: cloneDeep,
  isEmpty: value => value == null || value === '' || (Array.isArray(value) && !value.length),
  isEmptyObj: value => !value || !Object.keys(value).length
};
const box = { render(h) { return h('div', this.$slots.default); } };
for (const name of ['Button', 'Input', 'i-switch', 'Tooltip', 'Checkbox', 'CheckboxGroup', 'Dropdown', 'DropdownMenu', 'Tag', 'Tabs', 'TabPane', 'Divider', 'Radio', 'RadioGroup', 'Steps', 'Step', 'Poptip']) {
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
    if (name === '@/resources/init.js') return { $t: translate };
    if (name === '@/resources/api/http.js') return {};
    if (name === '@/resources/assets/js/util.js') return Vue.prototype.$utils;
    if (name === '@/resources/directives/v-click-outside-x.js') return { directive: {} };
    if (name.includes('scroll-hidden') || name.includes('TsResizeHandle')) return {};
    if (name === './index.js' && filename.endsWith('TsForm.vue')) return components;
    if (name.startsWith('@/')) return load(name.slice(2));
    if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), name));
    return require(name);
  };
  new Function('require', 'module', 'exports', code)(dependency, output, output.exports);
  if (sfc && sfc.template) Object.assign(output.exports.default, Vue.compile(sfc.template.content));
  cache.set(filename, output.exports);
  return output.exports;
}
for (const name of ['TsFormInput', 'TsFormSwitch', 'TsFormItem']) {
  components[name] = load('resources/plugins/TsForm/' + name + '.vue').default;
}
components.UserSelect = load('resources/components/UserSelect/UserSelect.vue').default;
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
    { name: 'userId', label: 'ID', type: 'text', maxlength: 50, validateList: ['required'], value: '' },
    { name: 'password', label: '密码', type: 'password', value: 'secret-pass', pageState: {includeValue: true} },
    { name: 'token', label: '令牌', type: 'slot', value: 'secret-token', pageState: {ignore: true} },
    { name: 'vipLevel', label: '等级', type: 'slot', value: 0, pageState: {includeValue: true} },
    { name: 'isActive', label: '激活', type: 'switch', value: 1, pageState: {includeValue: true} },
    { name: 'teamUuidList', label: '分组', type: 'userselect', multiple: true, groupList: ['team'], value: [] }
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
  assert.doesNotMatch(JSON.stringify([state, await vm.$pageState.inspect()]), /secret-|validMesage|validateList/);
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
  const {state, warnings} = await vm.$pageState.inspect();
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
  const inspection = await window.$pageState.inspect();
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
    {name: 'other', type: 'text', pageState: {includeValue: true}}
  ];
  await mount({
    data: { items, show: true },
    template: '<div v-show="show"><TsForm ref="userForm" :item-list="items"><span slot="vipLevel">VIP</span></TsForm></div>'
  });
  const fill = values => window.$pageState.fillForm('userForm', values);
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
  const fill = values => window.$pageState.fillForm('userForm', values);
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
