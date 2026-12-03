const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { transformSync } = require('@babel/core');
const { parse } = require('vue/compiler-sfc');
const { JSDOM } = require('jsdom');
const { cloneDeep, isPlainObject } = require('lodash');

// 挂载真实表单、日期面板和时间列表，仅隔离定位、基础外观组件和网络请求。
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
global.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
global.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
const Vue = require('vue/dist/vue.common.js');
Vue.config.productionTip = false;
Vue.config.devtools = false;
const errors = [];
Vue.config.errorHandler = error => errors.push(error);
const root = path.resolve(__dirname, '../../../../..');
const src = path.join(root, 'src');
const ui = path.join(root, 'node_modules/neatlogic-ui/iview');
const cache = new Map();
const roots = [];
const translations = Object.fromEntries(['form', 'page', 'term', 'message'].map(name => [name,
  JSON.parse(fs.readFileSync(path.join(src, 'resources/assets/languages', name, 'zh.json'), 'utf8'))
]));
const $t = (key, params = {}) => {
  const value = key.split('.').reduce((item, part) => item && item[part], translations);
  return Object.entries(params).reduce((text, [name, replacement]) => text.replace(`{${name}}`, replacement), typeof value == 'string' ? value : key);
};
const $utils = {
  deepClone: cloneDeep,
  isEmpty: value => value == null || value === '' || (Array.isArray(value) && value.length === 0) || (isPlainObject(value) && Object.keys(value).length === 0)
};
Vue.prototype.$t = $t;
Vue.prototype.$utils = $utils;
const drop = {
  methods: { update() {}, destroy() {} },
  render(h) { return h('div', this.$slots.default); }
};
const input = {
  props: ['value', 'readonly', 'disabled'],
  methods: { focus() { this.$el.focus(); }, blur() { this.$el.blur(); } },
  render(h) { return h('input', { domProps: { value: this.value }, attrs: { readonly: this.readonly, disabled: this.disabled } }); }
};
const button = {
  props: ['disabled'],
  render(h) { return h('button', { attrs: { disabled: this.disabled }, on: { click: event => this.$emit('click', event) } }, this.$slots.default); }
};
const icon = { render(h) { return h('i'); } };

// 使用工程已安装的编译器加载生产源码，日期解析和事件链路不使用替身。
function load(filename, transformedSource) {
  filename = [filename, `${filename}.js`, `${filename}.vue`, path.join(filename, 'index.js')].find(file => fs.existsSync(file) && fs.statSync(file).isFile());
  assert.ok(filename, '模块必须存在');
  // 构建回归可传入经过路径注入的源码，避免复用未经 loader 处理的组件缓存。
  if (!transformedSource && cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  if (!transformedSource) cache.set(filename, module);
  const source = transformedSource || fs.readFileSync(filename, 'utf8');
  const descriptor = filename.endsWith('.vue') ? parse({ source, filename }) : null;
  const code = transformSync(descriptor ? descriptor.script.content : source, {
    filename, babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  }).code;
  const localRequire = request => {
    if (request === 'vue') return Vue;
    if (request === '@/resources/init.js') return { $t };
    if (request === '@/resources/assets/js/util.js') return $utils;
    if (request === '@/resources/api/http.js') return {};
    if (request.startsWith('@')) return load(path.join(src, request.substring(2)));
    if (request.startsWith('neatlogic-ui/')) return load(path.join(root, 'node_modules', request));
    if (request.startsWith('.')) {
      const resolved = path.resolve(path.dirname(filename), request);
      if (resolved === path.join(ui, 'components/select/dropdown.vue')) return drop;
      if (resolved === path.join(ui, 'components/input/input.vue')) return input;
      if (resolved === path.join(ui, 'components/button/button.vue')) return button;
      if (resolved === path.join(ui, 'components/icon/icon.vue')) return icon;
      return load(resolved);
    }
    return createRequire(filename)(request);
  };
  new Function('module', 'exports', 'require', code)(module, module.exports, localRequire);
  if (descriptor && descriptor.template) Object.assign(module.exports.default, Vue.compile(descriptor.template.content));
  return module.exports;
}

const DatePicker = load(path.join(ui, 'components/date-picker/index.js')).default;
Vue.component('DatePicker', DatePicker);
Vue.component('TimePicker', load(path.join(ui, 'components/time-picker/index.js')).default);
const FormDatePicker = load(path.join(src, 'resources/plugins/TsForm/TsFormDatePicker.vue')).default;
const FormDate = load(path.join(src, 'resources/plugins/TsSheet/form/component/formdate.vue')).default;
// 挂载真实默认值配置模板，布局及无关输入组件使用替身，保留日期选择与配置写回逻辑。
const configLayout = { functional: true, render: (h, context) => h('div', context.children) };
const FormDateConfig = {
  ...load(path.join(src, 'resources/plugins/TsSheet/form/config/formdate-conf.vue')).default,
  components: {
    TsFormDatePicker: FormDatePicker,
    TsFormItem: configLayout, TsFormRadio: configLayout, TsFormSelect: configLayout, TsFormInput: configLayout,
    TsRow: configLayout, Col: configLayout, Checkbox: configLayout, Poptip: configLayout
  }
};
const dateUtils = load(path.join(ui, 'components/date-picker/util.js'));
$utils.handleInvalidDate = (value, format, styleType) => typeof value === 'string' ? dateUtils.parseDate(value, format.replace(/-/g, styleType || '-').replace(/\|/g, '')) : value;
$utils.getDateByFormat = (value, format) => dateUtils.formatDate(new Date(value), format);

async function flush() {
  // 底层选择器在 nextTick 发出 on-change，等待父级值回传及面板重新渲染。
  for (let i = 0; i < 6; i++) await Vue.nextTick();
  assert.deepEqual(errors.splice(0), []);
}
// 构建回归使用处理后的日期组件，其余用例沿用原组件。
async function mount(props = {}, sheet = false, formDate = FormDate) {
  const vm = new Vue({
    data: () => ({ value: props.value || '', format: props.format || 'yyyy-MM-dd HH:mm', style: props.style || '-', extra: props, okCount: 0, workCalls: 0 }),
    render(h) {
      return h(sheet ? formDate : FormDatePicker, {
        ref: 'field',
        props: sheet ? {
          ...this.extra, value: this.value, mode: 'read',
          formItem: { uuid: 'date1', config: { format: 'yyyy-MM-dd HH:mm', styleType: this.style, ...(this.extra.config || {}) } }
        } : { type: 'datetime', requireExplicitTime: true, ...this.extra, format: this.format, value: this.value },
        on: { [sheet ? 'setValue' : 'change']: value => { this.value = value; }, 'on-ok': () => { this.okCount++; } }
      });
    }
  });
  vm.$api = { framework: { form: { validFormDate: async() => { vm.workCalls++; return { Status: 'OK', Return: { result: true } }; } } } };
  Vue.prototype.$api = vm.$api;
  vm.$mount();
  document.body.appendChild(vm.$el);
  roots.push(vm);
  await flush();
  vm.field = sheet ? vm.$refs.field.$refs.formitem : vm.$refs.field;
  vm.picker = () => vm.field.$children[0];
  return vm;
}
async function pickDay(vm, day) {
  const picker = vm.picker();
  picker.handleFocus();
  await flush();
  const panel = picker.$refs.pickerPanel;
  panel.currentView = 'date';
  panel.pickerTable = 'date-table';
  panel.panelDate = new Date(2026, 11, 1);
  await flush();
  const table = panel.$refs.pickerTable;
  const cell = table.cells.find(item => item.date && item.date.getFullYear() === 2026 && item.date.getMonth() === 11 && item.date.getDate() === day);
  table.handleClick(cell, { stopPropagation() {} });
  await flush();
}
async function mountDefaultConfig(config = {}, disabled = false) {
  // 同时挂载编辑面板与表单组件，验证同一份默认值配置在选择、回填及保存校验中的行为。
  const vm = new Vue({
    data: () => ({ formItem: {
      uuid: 'date1', key: 'date1', label: '日期_1', handler: 'formdate',
      config: { format: 'yyyy-MM-dd HH:mm', styleType: '-', ...config }
    } }),
    render(h) {
      return h('div', [
        h(FormDateConfig, { ref: 'config', props: { formItem: this.formItem, formItemList: [this.formItem], disabled } }),
        h(FormDate, { ref: 'form', props: { formItem: this.formItem, formItemList: [this.formItem], mode: 'edit' } })
      ]);
    }
  });
  vm.$mount();
  document.body.appendChild(vm.$el);
  roots.push(vm);
  await flush();
  vm.field = vm.$refs.config.$children.find(child => child.$options.name === 'TsFormDatePicker');
  vm.picker = () => vm.field.$children[0];
  return vm;
}
async function selectTime(vm, part, value) {
  const panel = vm.picker().$refs.pickerPanel;
  if (panel.currentView !== 'time') panel.handleToggleTime();
  await flush();
  const spinner = panel.$refs.timePicker.$refs.timeSpinner;
  spinner.handleClick(part, spinner[`${part}List`].find(cell => cell.text === value));
  await flush();
}
async function confirm(vm) {
  // 通过真实确认按钮触发事件，覆盖面板、选择器及表单包装层的确认链路。
  const buttons = vm.picker().$refs.pickerPanel.$el.querySelectorAll('button');
  buttons[buttons.length - 1].click();
  await flush();
}
test.afterEach(async() => {
  roots.splice(0).forEach(vm => { vm.$destroy(); vm.$el.remove(); });
  await flush();
});
test.after(() => dom.window.close());

// 模拟发布环境的换行与真实路径注入，验证预览渲染和保存所需的继承校验方法。
for (const [name, newline] of [['LF', '\n'], ['CRLF', '\r\n']]) {
  test(`${name} 源码经路径注入后正常显示日期组件并保留保存校验`, async() => {
    const filename = path.join(src, 'resources/plugins/TsSheet/form/component/formdate.vue');
    const source = fs.readFileSync(filename, 'utf8').replace(/\r\n/g, '\n').replace(/\n/g, newline);
    const transformed = require(path.join(root, 'vue-path-injector.js')).call({ rootContext: root, resourcePath: filename }, source);
    const descriptor = parse({ source: transformed, filename });
    assert.deepEqual(descriptor.errors, []);
    assert.ok(descriptor.script, '路径注入不得吞掉组件 script');
    const vm = await mount({}, true, load(filename, transformed).default);
    assert.ok(vm.$el.querySelector('input'), '预览必须渲染日期输入框');
    const field = vm.$refs.field;
    assert.equal(typeof field.validConfigBase, 'function');
    Vue.set(field.formItem, 'key', 'date1');
    Vue.set(field.formItem, 'label', '日期_1');
    assert.deepEqual(field.validConfigBase(), []);
    // 保存校验仍阻止不完整的默认时间，不能通过跳过校验来掩盖组件加载异常。
    Vue.set(field.formItem.config, 'defaultValue', 'others_2026-12-02');
    assert.deepEqual(field.validConfigBase(), [{ field: 'defaultValue', error: '请选择时间' }]);
    field.formItem.config.defaultValue = 'others_2026-12-02 00:00';
    assert.deepEqual(field.validConfigBase(), []);
  });
}

for (const [style, date] of [['-', '2026-12-02'], ['/', '2026/12/02'], ['|', '20261202']]) {
  test(`${style} 样式：编辑面板指定日期默认值的选择、失焦及保存校验`, async() => {
    const vm = await mountDefaultConfig({ styleType: style });
    await pickDay(vm, 2);
    assert.equal(vm.field.$el.querySelector('input').value, date);
    assert.equal(vm.formItem.config.defaultValue, `others_${date}`);
    assert.deepEqual(vm.$refs.form.validConfigBase(), [{ field: 'defaultValue', error: '请选择时间' }]);
    await confirm(vm);
    assert.equal(vm.picker().visible, true);
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]').textContent, '请选择时间');
    vm.picker().$refs.pickerPanel.$el.querySelector('button').click();
    await flush();
    assert.equal(vm.field.validMesage, '');
    assert.equal(vm.field.isTimePending, true);
    document.body.click();
    await flush();
    assert.equal(vm.field.validMesage, '请选择时间');
    vm.picker().handleFocus();
    await flush();
    await selectTime(vm, 'minutes', 0);
    await confirm(vm);
    assert.equal(vm.picker().visible, false);
    assert.equal(vm.formItem.config.defaultValue, `others_${date} 00:00`);
    assert.deepEqual(vm.$refs.form.validConfigBase(), []);
    await pickDay(vm, 3);
    assert.equal(vm.formItem.config.defaultValue, `others_${date.replace(/02$/, '03')}`);
    assert.equal(vm.field.isTimePending, true);
    // 未选时间时切换日期样式，仍保持日期单独值，不丢失日期或自动补零。
    vm.formItem.config.styleType = style === '/' ? '|' : '/';
    await flush();
    assert.equal(vm.formItem.config.defaultValue, style === '/' ? 'others_20261203' : 'others_2026/12/03');
    assert.equal(vm.field.isTimePending, true);
    vm.picker().handleClear();
    await flush();
    assert.equal(vm.formItem.config.defaultValue, 'others');
    assert.equal(vm.field.validMesage, '');
    assert.deepEqual(vm.$refs.form.validConfigBase(), []);
    // 已保存的完整午夜值正常回填，更换日期后才重新要求选择时间。
    const filled = await mountDefaultConfig({ styleType: style, defaultValue: `others_${date} 00:00` });
    assert.equal(filled.field.$el.querySelector('input').value, `${date} 00:00`);
    assert.equal(filled.field.isTimePending, false);
    assert.deepEqual(filled.$refs.form.validConfigBase(), []);
    await pickDay(filled, 3);
    assert.equal(filled.field.isTimePending, true);
  });
  test(`${style} 样式：日期单独值、确认拦截、显式午夜、更换日期、表单提交`, async() => {
    const vm = await mount({ style, config: { validType: ['workdate'] } }, true);
    await pickDay(vm, 2);
    assert.equal(vm.value, date);
    assert.equal(vm.$el.querySelector('input').value, date);
    assert.equal(vm.field.validMesage, '');
    await confirm(vm);
    assert.equal(vm.field.validMesage, '请选择时间');
    assert.equal(vm.picker().visible, true);
    assert.equal(vm.picker().opened, true);
    // 提示必须在展开的面板内部，不能只断言输入框下方存在一段可能被遮住的文字。
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]').textContent, '请选择时间');
    assert.ok((await vm.$refs.field.validData({ channelUuid: 'channel' })).length);
    assert.equal(vm.workCalls, 0);
    // 点击真实“选择时间”按钮即清除提示，但日期值及时间待选择状态必须保持。
    vm.picker().$refs.pickerPanel.$el.querySelector('button').click();
    await flush();
    assert.equal(vm.picker().$refs.pickerPanel.currentView, 'time');
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]'), null);
    assert.equal(vm.field.validMesage, '');
    assert.equal(vm.value, date);
    assert.equal(vm.field.isTimePending, true);
    // 未点小时或分钟直接确认，仍需重新提示并阻止面板关闭。
    await confirm(vm);
    assert.equal(vm.picker().visible, true);
    assert.equal(vm.field.validMesage, '请选择时间');
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]').textContent, '请选择时间');
    await selectTime(vm, 'minutes', 0);
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]'), null);
    assert.equal(vm.value, `${date} 00:00`);
    assert.equal(vm.field.valid(), true);
    await confirm(vm);
    assert.equal(vm.picker().visible, false);
    assert.deepEqual(await vm.$refs.field.validData({ channelUuid: 'channel' }), []);
    assert.equal(vm.workCalls, 1);
    await pickDay(vm, 3);
    assert.equal(vm.value, date.replace(/02$/, '03'));
    assert.equal(vm.field.valid(), false);
    await selectTime(vm, 'hours', 9);
    await selectTime(vm, 'minutes', 30);
    assert.equal(vm.value, `${date.replace(/02$/, '03')} 09:30`);
    // 重新点击同一天不能把已主动选择的时间静默变为 00:00。
    await pickDay(vm, 3);
    assert.equal(vm.value, `${date.replace(/02$/, '03')} 09:30`);
    await pickDay(vm, 4);
    await selectTime(vm, 'minutes', 15);
    assert.equal(vm.value, `${date.replace(/02$/, '04')} 00:15`);
  });
  test(`${style} 样式：完整回填、日期单独值回填及清空重开`, async() => {
    const vm = await mount({ format: `yyyy${style}MM${style}dd HH:mm`, value: `${date} 00:00` });
    assert.equal(vm.field.valid(), true);
    assert.equal(vm.$el.querySelector('input').value, `${date} 00:00`);
    vm.value = date;
    await flush();
    assert.equal(vm.field.valid(), false);
    vm.picker().handleFocus();
    await flush();
    vm.picker().handleClose();
    await flush();
    vm.picker().handleFocus();
    await flush();
    await confirm(vm);
    assert.equal(vm.field.validMesage, '请选择时间');
    assert.equal(vm.okCount, 0);
    vm.picker().handleClear();
    await flush();
    // 清空后面板提示与原输入框提示同步消失。
    assert.equal(vm.picker().$refs.pickerPanel.$el.querySelector('[role="alert"]'), null);
    assert.equal(vm.value, null);
    assert.equal(vm.field.valid(), true);
    assert.equal(vm.field.validMesage, '');
    await pickDay(vm, 2);
    assert.equal(vm.value, date);
    assert.equal(vm.field.valid(), false);
    vm.value = `${date} 18:40`;
    await flush();
    assert.equal(vm.field.valid(), true);
    assert.equal(vm.$el.querySelector('input').value, `${date} 18:40`);
  });
  test(`${style} 样式：切换字段和点击空白处校验时间，面板内切换不误报`, async() => {
    const vm = await mount({ style, config: { validType: ['workdate'] } }, true);
    const other = await mount({ type: 'date', format: 'yyyy-MM-dd' });
    await pickDay(vm, 2);
    assert.equal(vm.field.validMesage, '');
    // 点击另一个日期输入框，走真实外部点击事件，原字段应显示提示且不发工作时间请求。
    other.$el.querySelector('input').click();
    await flush();
    assert.equal(vm.picker().visible, false);
    assert.equal(vm.value, date);
    assert.equal(vm.field.validMesage, '请选择时间');
    assert.equal(vm.$el.querySelector('.form-error-tip').textContent, '请选择时间');
    assert.equal(vm.workCalls, 0);
    vm.$el.querySelector('input').click();
    await flush();
    vm.picker().$refs.pickerPanel.$el.querySelector('button').click();
    await flush();
    assert.equal(vm.picker().visible, true);
    assert.equal(vm.field.validMesage, '');
    // 打开时间面板后未选时间就离开，必须重新提示；完成时间后离开不应误报。
    document.body.click();
    await flush();
    assert.equal(vm.picker().visible, false);
    assert.equal(vm.field.validMesage, '请选择时间');
    vm.$el.querySelector('input').click();
    await flush();
    await selectTime(vm, 'hours', 0);
    document.body.click();
    await flush();
    assert.equal(vm.picker().visible, false);
    assert.equal(vm.value, `${date} 00:00`);
    assert.equal(vm.field.validMesage, '');
    // 清空后再次打开并离开，非必填空值保持无错误提示。
    vm.picker().handleClear();
    await flush();
    vm.$el.querySelector('input').click();
    await flush();
    document.body.click();
    await flush();
    assert.equal(vm.value, null);
    assert.equal(vm.field.validMesage, '');
  });
}

test('编辑面板纯日期、相对日期默认值与禁用状态保持兼容', async() => {
  // 时间必选只用于年月日时分格式的指定日期，其他默认值模式保持原规则。
  for (const [format, value] of [['yyyy-MM-dd', '2026-12-02'], ['yyyy-MM', '2026-12'], ['yyyy', '2026']]) {
    const vm = await mountDefaultConfig({ format, defaultValue: `others_${value}` });
    assert.equal(vm.field.isExplicitTimeRequired, false);
    assert.deepEqual(vm.$refs.form.validConfigBase(), []);
  }
  for (const defaultValue of ['equal', 'less-than_1_day', 'greater-than_1_day']) {
    const vm = await mountDefaultConfig({ defaultValue });
    assert.equal(vm.field, undefined);
    assert.deepEqual(vm.$refs.form.validConfigBase(), []);
  }
  const disabled = await mountDefaultConfig({ defaultValue: 'others_2026-12-02 00:00' }, true);
  assert.equal(disabled.field.disabled, true);
  assert.equal(disabled.field.$el.querySelector('input').disabled, true);
});

test('三种样式切换保留日期及时间选择状态', async() => {
  const vm = await mount({}, true);
  await pickDay(vm, 2);
  for (const [style, date] of [['/', '2026/12/02'], ['|', '20261202'], ['-', '2026-12-02']]) {
    vm.style = style;
    await flush();
    assert.equal(vm.value, date);
    assert.equal(vm.$el.querySelector('input').value, date);
    assert.equal(vm.field.valid(), false);
  }
  await selectTime(vm, 'hours', 8);
  for (const [style, date] of [['/', '2026/12/02'], ['|', '20261202'], ['-', '2026-12-02']]) {
    vm.style = style;
    await flush();
    assert.equal(vm.value, `${date} 08:00`);
    assert.equal(vm.field.valid(), true);
  }
});

test('非必填空值、必填、只读禁用和默认关闭的公共组件保持兼容', async() => {
  const empty = await mount();
  assert.equal(empty.field.valid(), true);
  const required = await mount({ validateList: ['required'] });
  assert.equal(required.field.valid(), false);
  for (const prop of ['readonly', 'disabled']) {
    const vm = await mount({ [prop]: true, value: '2026-12-02' });
    assert.equal(vm.field.valid(), true);
  }
  const normal = await mount({ requireExplicitTime: false });
  await pickDay(normal, 2);
  assert.equal(normal.value, '2026-12-02 00:00');
  await confirm(normal);
  assert.equal(normal.okCount, 1);
  for (const [type, format] of [['date', 'yyyy-MM-dd'], ['month', 'yyyy-MM'], ['year', 'yyyy']]) {
    const vm = await mount({ type, format });
    assert.equal(vm.field.isExplicitTimeRequired, false);
    assert.equal(vm.field.valid(), true);
  }
});

test('时间缺失优先于范围规则，时间补全后继续校验', async() => {
  let comparisons = 0;
  const vm = await mount({ validateList: [{ validator: () => { comparisons++; return false; }, message: '超出日期范围' }] });
  await pickDay(vm, 2);
  assert.equal(comparisons, 0);
  assert.equal(vm.field.valid(), false);
  assert.equal(vm.field.validMesage, '请选择时间');
  assert.equal(comparisons, 0);
  await selectTime(vm, 'hours', 9);
  assert.ok(comparisons > 0);
  assert.equal(vm.field.valid(), false);
  assert.equal(vm.field.validMesage, '超出日期范围');
});

test('完整默认时间及时间戳回填不要求重新选择，日期默认值需要补选时间', async() => {
  // 使用表单已有 others 默认值及真实午夜时间戳，验证初始化不会被当作用户选日期。
  const complete = await mount({ value: 'others_2026-12-02 00:00' }, true);
  assert.equal(complete.value, '2026-12-02 00:00');
  assert.equal(complete.field.valid(), true);
  const partial = await mount({ value: 'others_2026-12-02' }, true);
  assert.equal(partial.value, '2026-12-02');
  assert.equal(partial.field.valid(), false);
  const timestamp = await mount({ value: new Date(2026, 11, 2).getTime() });
  assert.equal(timestamp.$el.querySelector('input').value, '2026-12-02 00:00');
  assert.equal(timestamp.field.valid(), true);
});
