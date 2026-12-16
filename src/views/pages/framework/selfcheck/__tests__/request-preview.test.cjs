// 使用真实 JSON 查看器验证请求只读预览，替换编辑器以检查传入的原文。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { parseComponent } = require('vue/compiler-sfc');
const dom = new JSDOM('<!DOCTYPE html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
// JsonViewer 使用 innerText 写入节点，JSDOM 未实现该属性。
Object.defineProperty(HTMLElement.prototype, 'innerText', {
  get() { return this.textContent; },
  set(value) { this.textContent = value; }
});
const Vue = require('vue/dist/vue.common.js');
Vue.config.productionTip = false;
Vue.config.devtools = false;
Vue.prototype.$t = key => key;
Vue.component('Button', { template: '<button @click="$emit(\'click\')"><slot/></button>' });
const read = file => parseComponent(fs.readFileSync(path.resolve(__dirname, '..', file + '.vue'), 'utf8'));

// 编译真实模板，同步加载 JSON 查看器。
function component(file, fields) {
  const sfc = read(file);
  const options = new Function('RequestFields', sfc.script.content.replace(/^import .*;$/gm, '').replace('export default', 'return'))(fields);
  if (fields) options.components.TsMonacoEditor = { props: ['value'], template: '<pre>{{ value }}</pre>' };
  if (!fields) options.components.JsonViewer = require('vue-json-viewer').default;
  return Vue.extend({ ...options, template: sfc.template.content });
}
const Preview = component('request-preview', component('request-fields'));
const mount = (value, truncated = false) => new Preview({ propsData: { modelUri: 'test', value, truncated } }).$mount();

test('仅首层显示标签，嵌套消息交给 JSON 查看器，保留占位符、长 ID、空值和原始请求', async () => {
  const value = { subscribeId: '1841321427140608001', content: JSON.stringify({ title: '${testId}', flag: false, count: 0, list: ['<tag>', null] }) };
  const source = JSON.stringify(value);
  const instance = mount(source);
  const root = instance.$el;
  assert.equal(root.querySelectorAll('.request-field').length, 2);
  assert.equal(root.querySelectorAll('.jv-container').length, 1);
  assert.ok(root.textContent.includes(value.subscribeId));
  await new Promise(resolve => setImmediate(resolve));
  const content = root.querySelector('.jv-container').textContent;
  for (const part of ['title', '${testId}', 'false', '0', 'list']) assert.ok(content.includes(part), content);
  assert.deepEqual(instance.fields[1].json.list.slice(), ['<tag>', null]);
  assert.equal(root.querySelector('tag'), null);
  root.querySelector('button').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(root.querySelector('pre').textContent, source);
  instance.$destroy();
});

test('对象、数组和字符串数组均使用 JSON 查看器，嵌套字符串不再递归解析', () => {
  const instance = mount({ meta: { text: '{"a":1}' }, list: [1, 2], ids: '[]', empty: {}, plain: 'abc' });
  assert.equal(instance.$el.querySelectorAll('.request-field').length, 5);
  assert.equal(instance.$el.querySelectorAll('.jv-container').length, 4);
  assert.equal(instance.fields[0].json.text, '{"a":1}');
  instance.$destroy();
});

test('仅显示快照已有内容，截断、非法 JSON、超长整数和超限数组保留原文', () => {
  const masked = mount({ content: '******' });
  assert.match(masked.$el.textContent, /content.*\*{6}/);
  masked.$destroy();
  for (const [source, truncated] of [['{"a":1}', true], ['{"a":'], ['{"id":1841321427140608001}'], [JSON.stringify(Array(301).fill(1))]]) {
    const instance = mount(source, truncated);
    assert.equal(instance.$el.querySelector('pre').textContent, source);
    instance.$destroy();
  }
});

test('编辑和执行使用同一请求预览，并按请求、策略、脚本、条件排序', () => {
  for (const file of ['scenario-item-preview', 'execution-result']) {
    const template = read(file).template.content;
    assert.match(template, /<RequestPreview/);
    const names = [...template.matchAll(/<TabPane\b[^>]*name="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(names.filter(name => ['request', 'strategy', 'script', 'condition'].includes(name)), ['request', 'strategy', 'script', 'condition']);
    if (file === 'execution-result') assert.match(template, /:value="result.requestSnapshot"/);
  }
});
