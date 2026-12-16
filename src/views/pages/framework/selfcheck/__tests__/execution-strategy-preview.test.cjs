// 在独立 DOM 中渲染策略组件，验证历史快照和只读展示。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { parseComponent } = require('vue/compiler-sfc');
const dom = new JSDOM('<!DOCTYPE html>');
global.window = dom.window;
global.document = dom.window.document;
const Vue = require('vue/dist/vue.common.js');
Vue.config.productionTip = false;
Vue.config.devtools = false;
const labels = require('../../../../../resources/assets/languages/term/zh.json').framework.selfcheck;
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const compileCondition = new Function(read('selfcheck-condition.js').replace(/export function/g, 'function') + '\nreturn compileCondition;')();
const sfc = parseComponent(read('execution-strategy-preview.vue'));
const options = new Function(sfc.script.content.replace(/^import .*;$/gm, '').replace('export default', 'return'))();

// 模拟表格的行选择字段写入，确保不影响原始数据。
const Preview = Vue.extend({
  ...options,
  template: sfc.template.content,
  components: {
    Row: { template: '<div><slot/></div>' },
    Col: { template: '<div><slot/></div>' },
    TsTable: {
      props: ['tbodyList'],
      render(h) {
        return h('div', this.tbodyList.map(row => {
          row._selected = true;
          return h('div', [this.$scopedSlots.path({ row }), this.$scopedSlots.name({ row })]);
        }));
      }
    }
  },
  methods: {
    $t(key, args) {
      return labels[key.split('.').pop()].replace(/\{(\w+)\}/g, (_, name) => args[name]);
    }
  }
});

// 每次渲染均校验配置值未被改写。
function preview(config, risk = 'READ_ONLY') {
  const before = JSON.stringify(config);
  const instance = new Preview({ propsData: { config, risk } }).$mount();
  const text = instance.$el.textContent.replace(/\s+/g, " ");
  instance.$destroy();
  assert.equal(JSON.stringify(config), before);
  return text;
}

test('单次执行展示失败处理和输出映射，不暴露内部字段', () => {
  const text = preview({ stopOnFailure: 1, outputs: [{ name: 'testId', path: 'response.testId', _selected: false }] }, 'EXTERNAL_EFFECT');
  assert.match(text, /执行一次.*终止场景.*response\.testId.*testId/);
  assert.doesNotMatch(text, /前置条件|无条件|_selected|清理时机|pollInterval/);
});

test('轮询间隔兼容旧时限，单次执行和清理时机与执行器一致', () => {
  assert.match(preview({ pollTimeout: 25, maxAttempts: 10 }), /每隔 3 秒轮询，最多执行 10 次/);
  assert.match(preview({ pollInterval: 2, maxAttempts: 4 }), /每隔 2 秒轮询，最多执行 4 次/);
  assert.match(preview({ pollInterval: 0, maxAttempts: 4 }), /执行一次.*继续执行后续步骤/);
  assert.match(preview({}, 'SELF_CLEANING'), /步骤结束后清理/);
  assert.match(preview({ cleanupAtEnd: 1 }, 'SELF_CLEANING'), /场景结束后清理/);
});

// 用只读文本替身检查脚本回退，不启动 Monaco 工作线程。
const conditionSfc = parseComponent(read('condition-preview.vue'));
const conditionOptions = new Function('compileCondition', 'createSelfCheckLanguageExtension',
  conditionSfc.script.content.replace(/^import .*;$/gm, '').replace('export default', 'return'))(compileCondition, () => ({}));
const Condition = Vue.extend({
  ...conditionOptions,
  template: conditionSfc.template.content,
  methods: Preview.options.methods,
  components: {
    TsMonacoEditor: { props: ['value'], template: '<pre>{{ value }}</pre>' }
  }
});

// 已配置的条件只在独立页签显示。
function conditionText(config) {
  assert.doesNotMatch(preview(config), /前置条件|无条件|满足任一条件|满足全部条件|return/);
  const instance = new Condition({ propsData: { config, modelUri: 'test' } }).$mount();
  const text = instance.$el.textContent.replace(/\s+/g, ' ');
  instance.$destroy();
  return text;
}

test('展示匹配的可视化条件，空值判断隐藏比较值', () => {
  const conditionRules = { join: 'any', rows: [{ name: 'count', operator: 'gt', value: '3' }] };
  assert.match(conditionText({ conditionRules, conditionScript: compileCondition(conditionRules) }), /满足任一条件.*count.*大于.*3/);
  const all = { join: 'all', rows: [{ name: 'testId', operator: 'notempty', value: 'unused' }] };
  const text = conditionText({ conditionRules: all, conditionScript: compileCondition(all) });
  assert.match(text, /满足全部条件.*testId.*不为空/);
  assert.doesNotMatch(text, /unused|return/);
});

test('手写脚本及不匹配的旧规则展示实际脚本', () => {
  const conditionRules = { join: 'any', rows: [{ name: 'count', operator: 'gt', value: '3' }] };
  const conditionScript = 'return "<tag>";';
  assert.equal(conditionText({ conditionRules, conditionScript }), conditionScript);
  assert.equal(conditionText({ conditionScript }), conditionScript);
});

test('动态前置条件页签在各入口均使用共享预览并固定在末尾', () => {
  for (const file of ['scenario-item-preview.vue', 'execution-result.vue', '../api/api-manage-selfcheck.vue']) {
    const template = parseComponent(read(file)).template.content;
    const tabs = [...template.matchAll(/<TabPane\b[^>]*>/g)].map(([tag]) => ({
      name: tag.match(/name="([^"]+)"/)[1],
      index: Number(tag.match(/:index="(\d+)"/)[1])
    }));
    assert.deepEqual(tabs.map(tab => tab.index), tabs.map((_, i) => i + 1));
    assert.equal(tabs.at(-1).name, 'condition');
    assert.match(template, /name="condition"[^>]*>\s*<ConditionPreview/);
  }
});
