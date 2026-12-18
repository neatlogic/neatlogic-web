# 页面状态采集

页面入口等待一次 Vue 更新，从当前路由的业务实例读取快照。控件入口同步读取当前子树。快照只包含可序列化的语义数据，不监听输入、不持久化、不主动执行校验或发请求。异步选项或详情尚未返回时，只会读到当时的状态。

## 试用

在开发服务登录拥有 `USER_MODIFY` 权限的账号，打开当前租户下的 `framework.html#/user-addview-test`。无菜单入口。可附加 `?uuid=用户UUID&key=user&readonly=true` 查看已有用户，切换到授权页签用 `key=auth`，`userId` 可补充账号初始值。

点击“查看页面状态”展开或复制 JSON。关闭后可继续编辑，再次点击重新采集。测试页不提交用户和授权修改，也不获取或重置令牌。输入 ID 时沿用正式页面带 `neatlogic-validfield: userId` 的唯一性校验。测试页开放账号、姓名、邮箱、手机、是否激活、VIP 等级及团队、角色的当前值。选择器的 value 为带类型前缀的已选标识，displayValue 为对应的名称。密码和令牌不显示实际值。复制快照时请注意其中的个人信息。授权面板单独显示分组和权限的勾选及可编辑状态。

```js
// 开发环境控制台
await window.$pageState.getState()
await window.$pageState.getState({ activeOnly: true })
await window.$pageState.inspect()

// 业务组件内
const page = await this.$pageState.getState()
const form = this.$refs.userForm.nlPageGetState()
```

无路由实例时返回 null。页面层保留主页面和可见弹窗，最上层标记为 active。只取活动层时仍保留页面元数据，有弹窗则 children 只包含最上层弹窗。组件入口只返回当前子树。开发环境 inspect 返回 state 和 warnings，可检查标识缺失、同级重名、敏感取值、采集异常和页面尚未加载等问题。

## 开发环境自动填写

新增用户第一步点击“填入示例数据”，只补齐空白的 ID、姓名、邮箱和电话。也可以关闭状态弹窗，在控制台用状态树中的表单名和字段名指定新值。组件内使用同样的 `this.$pageState.fillForm`。

```js
const result = await window.$pageState.fillForm('userForm', {
  userName: 'Demo',
  email: 'demo@example.com',
  vipLevel: 1,
  isActive: 0
})
result
```

- 仅活动层中唯一的可编辑表单可寻址。开发环境中 TsForm 内已接入的有名可编辑控件默认可读写。可通过 `pageState: {writable: false}` 限制写入，`includeValue: false` 同时关闭取值与写入，敏感字段必须标记 `sensitive: true`。生产环境不注册填写 API。
- 文本、邮箱、电话和多行文本传字符串。开关及直接绑定配置项 value 的枚举插槽使用快照中的 allowedValues，保留数字类型。插槽需另行声明 `pageState.allowedValues`。团队和角色多选使用带前缀的标识数组，如 `{roleUuidList: ['role#实际角色UUID']}`，传空数组清空。未搜索过且不在已选列表的标识可能返回 `search-required`，角色变更还会触发继承权限查询。
- 返回 `{ok, updated, errors, state}`。updated 为已执行变更的字段名，跳过相同值。errors 只提供字段名和错误码。预检失败时整批不写入，写入过程中如果后续字段状态改变或控件报错则停止，已完成项不回滚。state 是 Vue 更新后的活动层快照。
- ok 只表示填写调用成功。控件沿用原有 change 事件，失焦校验、远程校验或授权查询可能尚未完成，可稍后再次调用 `$pageState.getState()`。填写接口不会提交表单。

- 单选和复选按当前可选的 `options` 传值，复选传数组。日期和时间使用面板的 `format` 文本，范围传有序的两个值。自定义对象返回模式暂不开放写入。
- 表单联动后重新采集活动层，字段结构变化时回传新快照并刷新本轮工具声明。仅采集已经渲染的字段，异步选项尚未加载时可稍后重试。原有 change 事件可能发起查询或其他业务动作。

- TsCodemirror 通过 `codeMode` 描述语言，按字符串读写整段文本。支持静态 v-model。使用 `:value.sync` 时需声明 name 或 pageState.key，并建议用国际化 description 标注用途。未命名的同步编辑器、只读范例、加载中的编辑器不采集。编辑器正文可能包含凭据，敏感编辑器必须声明 `pageState.sensitive` 或 `ignore`。填写不调用执行或保存接口。

## AI 侧栏试用

使用已加载页面工具的 AI 后端和支持 Function Calling 的聊天模型。在开发环境打开用户测试页，点击右上角 AI 图标，打开“感知当前页面”。例如发送“把用户名改成张三，设为 VIP，关闭激活，并加入运维部”。测试页仅改动本地表单。用户密码仍需手动输入。

- 新会话默认关闭。开关按租户和会话保存在当前标签页，切换页面会保留开关并作废上一页尚未执行的调用。开启期间，发送消息会携带活动表单的精简状态，包括可编辑的姓名、电话等值。测试时建议使用虚构数据。
- 模型可以调用 `search_options`。底层 `searchOptions(form, field, keyword)` 复用 UserSelect 或 TsFormSelect 的选项来源，下拉选项必须先搜索或已经选中。唯一匹配的标识可供本轮 `fill_form` 使用。多个候选先填写其他字段，再通过聊天按钮追加选择。无匹配时换用更具体的关键词。
- `fill_form` 通过页面 API 执行并回读实际值，同一表单等待模型期间手动改过的目标字段可能被覆盖。页面操作摘要仅记录字段和结果。原始聊天消息仍按已有会话机制保存。
- 首版使用单节点内存传递工具参数和回执，SSE 与回执请求需落到同一进程。每轮最多调用模型八次，每次工具回执最长等待 30 秒。历史记录不会再次执行填写。

## 选项与作用域

页面级 API 名称不变。组件级方法统一使用 `nlPage` 前缀，原组件上的 `getState` 等同名方法不属于此协议。AI 每轮使用独立作用域。控制台可使用默认作用域，也可主动隔离查询。

```js
const scope = window.$pageState.createScope()
const { options, more } = await scope.searchOptions('userForm', 'roleUuidList', '管理员')
const exact = options.filter(item => item.text === '管理员')
if (!more && exact.length === 1) {
  await scope.fillForm('userForm', { roleUuidList: [exact[0].value] })
}
```

- 选择器 Mixin 的 `nlPageGetCapabilities()` 提供 `searchOptions`、`selectedOptions`、`selectOptions` 和影响选项范围的 `scope`，可用 `optionPath` 和 `isDisabled` 处理显示路径与禁用状态。方法留在本地，快照只展示布尔能力标记。通过 `registerWriter` 完成注册。
- 按当前已选项、同一作用域内当前实例的候选、可选的无副作用 `resolveOptions` 顺序查找。没有安全解析能力时保留原值，并返回 `search-required`。使用组件提供的查询条件和选择入口，禁止为填值重新组装业务请求。切换页面、重建实例或检索范围变化后需重新搜索。
- `UserSelect` 的原有回显会直接改动选择结果，因此不注册为解析能力。单项增减走原有点击选择逻辑，批量替换只触发一次联动。重复选择同一个值不会取消它。

## 接入约定

- 在组件本地引入专属 Mixin，组合 `mixins/base-state-mixin.js`。普通布局和业务组件可以透明穿透。避免在组件内定义其他用途的 nlPageGetState 同名方法。
- 实现 `nlPageGetSelfState(context)` 返回白名单对象，必须提供 type。返回 null 排除整棵子树。用 `nlPageGetChildrenState(context)` 控制递归，叶子返回空数组。必要时用 `nlPageMergeState(self, children, context)` 合并包装项与字段。禁止直接返回响应式对象、完整配置、DOM、事件、校验消息或请求参数。
- 配置式 TsForm 使用对象键或数组项 name。独立字段建议提供 name 和国际化 label。复用静态 ref 作为表单名，循环实例需要显式稳定标识。临时标识只用于当前实例，不可跨挂载引用。
- 字段配置或组件 prop 可使用 `pageState`。key 覆盖默认标识，description 提供国际化用途说明，ignore 排除子树，sensitive 禁止输出实际值，includeValue 显式开放非敏感基本类型值。标题、说明和标识使用固定语义，不能拼入账号、凭证等业务数据。自定义插槽从配置项读取值，不抓取正文。
- 仅采集已挂载并显示的组件，隐藏步骤、未激活页签及禁用显示的弹窗不参与。只读和禁用字段保留并标明不可编辑。hasError 表示当前已有错误，不代表执行了完整校验。
- 当前支持 TsContain、TsDialog、TsForm、TsFormItem、TsFormInput、TsFormSwitch、TsFormRadio、TsFormCheckbox、TsFormSelect、TsFormDatePicker、TsCodemirror、UserSelect 和用户管理 CommonAuth。未适配的控件不保证能提取状态。

## TsContain 独立控件

- 仅开发环境按需归集。容器把独立控件放到当前快照的 `virtualForm_<容器实例编号>`，不增加组件或 DOM。真实 TsForm、嵌套容器和弹窗独立处理。每次从当前状态读取表单名，不跨挂载复用。
- 优先使用 pageState.key、name、静态 v-model 点路径末段和 ref。重名时用完整路径区分，仍重复的字段及动态下标不进入虚拟表单。解析路径仅用于命名，写入仍走控件事件。
- 相邻 label 和工具栏纯文本只用于补充字段含义，请使用固定文案。自定义敏感字段必须标记 sensitive。只用于搜索、不希望发送的控件应指定 pageState.ignore。
- 页面状态 Mixin 禁止声明 watch 或调用 $watch。字段在采集时读取。弹窗通过挂载、更新和销毁钩子登记面板，仅面板或层级变化时通知；路由切换使用当前轮次的 afterEach，结束时释放。

## 回归检查

在 neatlogic-web 目录运行 `node --test src/resources/page-state/__tests__/*.cjs src/views/pages/framework/users/common/__tests__/*.cjs`。新增组件需覆盖可见性、重复采集、敏感值过滤及未保存输入。

## 自动感知表单和列表（开发环境）

标准组件在公共 Mixin 中按需采集。业务页面先用 `pageState` 声明语义和允许读取的范围，特殊关系优先用字段名映射。只有画布、拓扑等无法通过现有组件及声明表达的结构才考虑专属 Mixin。公共代码不得依赖业务模块、路由或接口。沿用 `nlPage` 方法前缀，不增加 watch、$watch、MutationObserver 或轮询。后续接入搜索、树和页签也遵循这些规则。

默认无需声明页面模式。打开页面感知后，聊天按当前路由和顶层弹窗重新采集。页面标题和弹窗标题分别保存在 `title` 和 `dialogTitle` 中。只采集已接入组件，不抓取整页正文。

- 可写表单保持原有工具能力。只读或禁用字段可按字段规则提供值，不能填写。可用 `writable: false` 单独关闭写入。
- 同时存在可写字段和可读表格时为 `mixed`，表格仅作参考，填写目标仍以当前表单的字段权限为准。
- 只有可读表格或只读字段时为 `readonly`。CombineSearcher 只提供已生效且符合规则的回显条件。
- 没有可读数据时为 `overview`，只给出实际页面身份、可用表头等概览，不推测列表内容。

TsTable 默认按展示列的键、标题及类型筛选名称、类型、状态、时间等常见列，规则见 `display-policy.js`。未知列、原始报文、凭证和 HTML 列不会自动提供正文。表格内的独立编辑控件仍遵循表单规则。使用 `ignore: true` 排除组件子树。表格声明 `readable: false` 时最多保留非敏感表头。

以下声明用于严格限制分析范围，适合只允许分析指定列的业务页面。

```vue
<TsContain :pageState="{ mode: 'readonly', title: viewTitle, loading: isLoading, viewMode, available: showList }">
  <template v-slot:content>
    <TsTable
      ref="devices"
      v-bind="tableData"
      keyName="id"
      :value="selectedIds"
      :pageState="{ readable: true, columns: ['name', 'status'] }"
    />
  </template>
</TsContain>
```

- 容器可用 `description` 补充业务含义。显式 `mode: 'readonly'` 只允许声明可读的表格，排除工具栏、搜索器和表单写入。加载中、视图不支持或勾选失效时不会回退到全页分析。
- 表格可单独声明 `columns` 替代自动列规则。列名取最终显示表头，值取主表体可见文字。列表形式允许整列，对象形式如 `{ name: true, properties: ['region'] }`。聚合列在子项元素上用 `:data-page-field="property.key"` 标记，必须逐个授权，空数组表示关闭。用 `data-page-ignore` 排除额外装饰文字。隐藏内容、操作列和嵌套表格不采集。不要授权可能包含凭证或个人隐私的自由文本，列名过滤无法识别所有敏感正文。
- 默认勾选优先，否则取当前页，含已展开的真实数据行。可声明 `parentKey`、`childCountKey`、`expandedKey` 和 `loadingKey`。主键仅用于本地匹配，行号取当前主表体位置，父行不在范围内时省略其引用。不会自动查询、刷新、展开或翻页。
- 所有表格共享 50 行和 32 KiB UTF-8 JSON 预算，每格最多 500 个字符，按完整行截断。检查 `await window.$pageState.inspect()` 中的 `scope`、`loadedCount`、`selectedCount`、`includedCount`、`truncated` 及诊断。表格没有数据时允许返回空列表。
- 用户在 AI_CHAT 打开页面感知并主动提问时采集一次。只读和概览轮次仅使用当前问题和快照，不装配工具、技能、检索或附件。实时回答和调试可见授权数据，含表格的历史回答只保存范围、数量及操作摘要。用户主动输入的问题仍按普通聊天保存。

### TsCard 卡片列表

普通分页和滚动加载都从当前 `list` 对应的主卡片读取，跳过新增占位卡。默认仅采集可见的 header 标题区。正文、页脚需要逐个授权，例如 `:pageState="{ columns: ['header', 'body', 'footer'] }"`。仅在确认区域内没有敏感信息时授权。局部使用 `data-page-ignore`，整组使用 `pageState.ignore`。自动过滤无法识别所有自由文本中的敏感信息。

复用 `tables` 协议，`type: 'card'` 表示每行是一张卡片，列对应授权区域。优先使用已勾选项，沿用 50 条、单格 500 字符和 32 KiB 的共同预算。不会加载下一页、调用插槽函数或发送原始对象。画布、SVG、操作栏和弹出层不作为卡片正文。独立表单按原有权限采集。严格只读容器仍需显式声明可读列表。

### 自定义分组列表与搜索框

在 TsContain 或 TsDialog 内，对使用原生标签渲染的分组列表，在模板上声明允许读取的展示文字。分组可跨普通布局、插槽和业务子组件，独立感知组件由自身负责。无需额外编写业务 Mixin。

```vue
<section :data-page-group="group.title">
  <div v-for="entry in group.entries" :key="entry.id" data-page-item>
    <span data-page-field="name" :data-page-label="$t('page.name')">{{ entry.name }}</span>
    <span data-page-field="description" :data-page-label="$t('page.description')">{{ entry.description }}</span>
  </div>
</section>
```

- 也可用空的 `data-page-group`，在组内标题元素标记 `data-page-title`。每组作为一个带标题的卡片列表进入 `tables`，按字段键对齐列，缺失项留空，复用 50 行和 32 KiB 总预算。
- 标记即授权。只标记可公开的可见短文本，避免在大段富文本、个人资料或含凭证的区域上标记。用 `data-page-ignore` 排除子树。只接受 Vue 模板中的声明，正文内动态插入的 HTML 不能声明新字段。
- InputSearcher 提供当前非空输入作为只读参考，不能据此推断查询已提交。使用 `pageState.ignore` 或 `pageState.sensitive` 排除敏感查询。采集不触发搜索、翻页或加载更多。
