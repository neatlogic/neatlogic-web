const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { JSDOM } = require('jsdom');
const { parseComponent } = require('vue/compiler-sfc');

test('自定义工具从只读切换到编辑时，自动高度编辑器使用 textarea 模式', async t => {
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  t.after(() => window.close());
  window.eval(readFileSync(require.resolve('vue/dist/vue.js'), 'utf8'));
  const Vue = window.Vue;
  Vue.config.ignoredElements = ['ArgumentView', 'ArgumentEdit', 'TsFormSelect', 'ParamDetail', 'Poptip'];
  const file = resolve(__dirname, '../detail/scriptDetail/common/version-edit.vue');
  const { template } = parseComponent(readFileSync(file, 'utf8'));
  // 渲染实际模板，检查传入 Monaco 的配置。浏览器聚焦引起的滚动需在 Chrome 中验证。
  const vm = new Vue({
    components: {
      TsMonacoEditor: { props: { autoHeight: Boolean, isReadOnly: Boolean, config: Object }, render: h => h('div') }
    },
    data: {
      isShow: true, isEdit: false, isInfoCode: false,
      versionVo: { parser: 'python', inputParamList: [], outputParamList: [] },
      paramMode: {}, parserConfig: {}, useLibConfig: {}, typeList: [], outputParamTypeList: [], setValidComponentsList: []
    },
    methods: { $t: key => key, changeParser() {}, onBlur() {} },
    template: template.content
  }).$mount();
  t.after(() => vm.$destroy());
  const editor = vm.$refs.TsMonacoEditor;
  assert.equal(editor.isReadOnly, true);
  vm.isEdit = true;
  await vm.$nextTick();
  assert.equal(editor.isReadOnly, false);
  assert.equal(editor.autoHeight, true);
  assert.equal(editor.config.editContext, false);
});
