# 页面状态采集

页面入口等待一次 Vue 更新，从当前路由的业务实例读取快照。控件入口同步读取当前子树。快照只包含可序列化的语义数据，不监听输入、不持久化、不主动执行校验或发请求。异步选项或详情尚未返回时，只会读到当时的状态。

## 新组件交付清单

每次新增 Vue 组件，或扩展组件的展示、编辑能力时，在同一任务中完成以下检查。先检查现有子组件的快照，再决定需要补充的能力。

| 组件职责 | 默认接入方式 | 参考实现 |
| --- | --- | --- |
| 布局、装饰、仅组合已有控件 | 保持透明递归，确认子组件状态仅出现一次。不要用返回 null 的 Mixin 包裹有效子树 | [递归采集](state-collector.js) |
| 独立表单控件、选择器 | 复用字段基类，提供稳定标识、标签、值类型及只读状态。需要写入时复用组件现有事件和选项能力 | [字段基类](mixins/form/form-state-mixin.js)、[选择器](mixins/form/ts-form-select-state-mixin.js) |
| 容器、弹窗、列表、卡片、搜索 | 在标准组件局部注册通用 Mixin。业务页面用声明补充字段、分组及可读范围 | [容器](mixins/ts-contain-state-mixin.js)、[表格](mixins/ts-table-state-mixin.js)、[卡片](mixins/ts-card-state-mixin.js) |
| 流程图等复杂结构 | 先复用已有投影和工厂。新增节点按类型提供授权字段，声明无法表达时才单独适配 | [图快照](graph-state.js) |

- [ ] **接入**　复用已有协议。新增通用 Mixin 放在 `mixins/` 或 `mixins/form/`，遵循 `*-state-mixin.js` 命名，组合 [BaseStateMixin](mixins/base-state-mixin.js) 或对应基类。方法使用 `nlPage` 前缀。禁止全局注入和在公共代码中判断业务路由。
- [ ] **按需采集**　直接读取本次采集时的组件状态。新旧感知 Mixin 禁用 `watch`、`$watch`、MutationObserver 和轮询。采集不触发校验、网络请求、翻页、展开或保存。
- [ ] **数据边界**　只返回当前活动层允许展示的字段。检查隐藏、加载中、未激活、只读、禁用和敏感状态，避免原始对象、完整 HTML 和凭据进入快照。只读信息和可编辑字段可共存，采集成功不代表允许写入。
- [ ] **端到端检查**　在开发环境用 `await window.$pageState.inspect()` 检查组件树，更新数据或切换弹窗后再次采集。涉及 AI 时还要核对 `compactPage` 的最终投影。新增顶层类型时同步接入前后端解析工厂，按需添加展示解析器。
- [ ] **回归**　有新增能力时在[状态测试](__tests__/page-state.test.cjs)或所属模块补充正反用例。验证原有绑定和事件、不可写状态及敏感信息过滤。交付说明采用了复用、声明、局部 Mixin 或透明透传中的哪种方式，并列出验证结果。

在 `neatlogic-web` 目录分别运行 `NODE_ENV=production node --test src/resources/page-state/__tests__/page-state.test.cjs` 和 `NODE_ENV=development node --test src/resources/page-state/__tests__/page-state.test.cjs`。

开发和生产环境均支持在普通 AI 聊天中开启“感知当前页面”，按需采集活动层、搜索选项和填写表单。仅开发环境提供控制台入口 `window.$pageState`、诊断方法 `inspect()` 和下方用户测试页。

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

## 自动填写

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

- 仅活动层中唯一的可编辑表单可寻址。TsForm 内已接入的有名可编辑控件默认可读写。可通过 `pageState: {writable: false}` 限制写入，`includeValue: false` 同时关闭取值与写入，敏感字段必须标记 `sensitive: true`。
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
- TsContain、TsDialog 负责划分采集范围。TsForm、TsFormItem 组织字段。TsFormInput、TsFormSwitch、TsFormRadio、TsFormCheckbox、TsFormSelect、TsFormDatePicker、TsCodemirror、UserSelect 和用户管理 CommonAuth 沿用各自的能力声明。

## 公共组件只读感知

下列组件按需采集，复用已有 `forms` 和 `tables` 协议，不注册写入、候选查询或执行操作。默认页面可以和可写控件共存。显式 `mode: 'readonly'` 仍沿用严格列表授权规则，排除表单字段和搜索条件。

| 接入方式 | 组件 | 提供给模型的信息 |
| --- | --- | --- |
| [展示字段](mixins/form/display-field-state-mixin.js) | TsFormTree、TsFormCascade、TsFormCascader、PoptipSelect | 当前选项名称或路径，多选按显示顺序提供名称数组。只读 `displayValue`，不发送原始选项、主键或展开面板 |
| 展示字段 | TimeSelect、TsQuartz | 已回显的时间范围、定时规则文字。未命名的独立时间筛选器使用只读摘要 |
| 展示字段 | TsCkeditor、TsMonacoEditor、TsMarkdownEditor、DslEditor | 默认只提供字段元数据和是否已填写。确认正文可共享后显式声明 `pageState.includeValue: true`，提供最多 500 字符的文本摘要。富文本只提取已渲染的文字 |
| [简表](mixins/ts-simple-table-state-mixin.js) | TsSimpleTable | 复用 TsTable 列授权、行校验和可见单元格规则 |
| [层级列表](mixins/display-list-state-mixin.js) | TsTree、TsDragTreeTable、TsZtree、ResourceTypeTree、TsUlList | 展示名称 `name`、父行号，按组件能力提供展开状态及高亮标记 `selected`。导航高亮不改变主表勾选范围。TsUlList 只读默认标题 |
| 层级列表 | TsStepList | 标题 `title`、顺序、展开状态。展开正文沿用子组件自身的权限，跳过操作区 |
| [展示摘要](mixins/display-summary-state-mixin.js) | CommonStatus、TsBreadcrumb、ReferenceSelect、ProcessTaskSearcher 的 condition-viewer | 独立显示的状态、路径、引用计数、已展示的查询标签。表格内由所在列统一控制 |
| [搜索词](mixins/input-searcher-state-mixin.js) | InputSearcher、TsBebouchSearch | 非空输入，仅作当前输入参考，不触发搜索 |

- 配置式表单提供 `name`，独立控件优先提供静态 `v-model` 或 `pageState.key`。TsFormHandler、FormItems 和纯布局继续由实际子控件提供状态。
- 严格只读容器内可用 `<TsTree :pageState="{ readable: true, columns: ['name'] }" :nodeList="nodes" />` 显式授权。树和列表仅采集当前已渲染的可见分支，不触发加载、翻页或展开。所有列表共享页面行数和字节预算。
- 自定义插槽可能包含业务敏感信息。使用 `data-page-ignore` 排除不应读取的局部内容，或在整个组件上声明 `pageState.ignore`。用户详情、附件正文、任意插槽、拓扑和表单设计画布不做通用全文采集。

## TsContain 独立控件

- 容器按需把独立控件放到当前快照的 `virtualForm_<容器实例编号>`，不增加组件或 DOM。真实 TsForm、嵌套容器和弹窗独立处理。每次从当前状态读取表单名，不跨挂载复用。
- 优先使用 pageState.key、name、静态 v-model 点路径末段和 ref。重名时用完整路径区分，仍重复的字段及动态下标不进入虚拟表单。解析路径仅用于命名，写入仍走控件事件。
- 相邻 label 和工具栏纯文本只用于补充字段含义，请使用固定文案。自定义敏感字段必须标记 sensitive。只用于搜索、不希望发送的控件应指定 pageState.ignore。
- 页面状态 Mixin 禁止声明 watch 或调用 $watch。字段在采集时读取。弹窗通过挂载、更新和销毁钩子登记面板，仅面板或层级变化时通知；路由切换使用当前轮次的 afterEach，结束时释放。

## 回归检查

在 neatlogic-web 目录运行 `node --test src/resources/page-state/__tests__/*.cjs src/views/pages/framework/users/common/__tests__/*.cjs`。新增组件需覆盖可见性、重复采集、敏感值过滤及未保存输入。

## 自动感知表单和列表

标准组件在公共 Mixin 中按需采集。业务页面先用 `pageState` 声明语义和允许读取的范围，特殊关系优先用字段名映射。只有画布、拓扑等无法通过现有组件及声明表达的结构才考虑专属 Mixin。公共代码不得依赖业务模块、路由或接口。沿用 `nlPage` 方法前缀，不增加 watch、$watch、MutationObserver 或轮询。后续接入其他组件也遵循这些规则。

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
- 用户在 AI_CHAT 打开页面感知并主动提问时采集一次。只读和概览轮次可结合历史文字问答理解追问，当前事实以本轮最新快照为准，不装配业务工具、技能、检索或附件。页面工具仅按授权提供版本读取和详情读取。
- 用户问题和完整分析回答按普通聊天保存，支持历史回放和后续追问。回答可能引用页面业务数据。授权快照和节点详情跟随会话保存和删除，按会话权限读取，即使原业务权限已收回。关闭感知停止新采集，仍可追问本会话的历史版本。调试正文仅供当轮使用，页面工具历史保留脱敏回执。已有数量摘要无法恢复为完整回答。

### 历史版本和追问

- 同一会话用 `run_id` 将页面消息绑定到原问题。模型回放时该问题前带 `{"pageVersion":"V1"}`，普通问题不添加版本。原始问题和检索改写不受影响。只有本轮实际采集的结构才带 `currentVersion`。
- 独立表 `ai_chat_page_fingerprint` 按消息编号保存版本，只有实体行保存指纹。正文仍保存在 `ai_chat_message.context`。同一对象重现旧状态时复用原版本，`page_source_id` 直接指向保存正文的记录。例如 V1、V2、V1 对应三次提问和两份正文。版本号最大值与当前问题使用的版本可能不同。
- 指纹只在同一会话内去重。不同会话即使指纹值相同，也分别保存正文。删除会话时，在同一事务内按会话范围清理全部索引和消息，删除根会话包含所属子会话。不要按指纹值跨会话删除。
- 历史问题只携带版本引用。模型需要比较时通过 `read_version` 传入 `version` 获取结构，或传 `offset` 按创建顺序从新到旧查询目录，每页 10 个版本。读取旧详情要同时传对应版本和该版本的 `refs`。同一轮最多缓存两份已读取的正文。历史引用不得用于填表或触发浏览器操作。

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

## 混合页面与流程图

- 顶层按类型组织，支持 `forms`、`tables`、`graphs`、`charts`，空分类省略。图表与表单可以共存，图表不提供写入能力。只有可写表单字段允许填写。公共组件优先提供能力，页面用 pageState 补充语义，特殊画布才扩展专属 Mixin。方法用 nlPage 前缀，禁止增加 watch、$watch、MutationObserver 或轮询。
- 流程编辑器通过 pageState.graphId 声明画布。提问时读取当前节点和有向连线，为节点分配图内编号；配置弹窗通过 pageState.relatedGraph 关联唯一画布，仅保留图。未确认的规则不进入详情，pendingChanges 提示用户存在草稿。
- 节点定义在 nlPageStateMixins 中声明带 key 和 nlPageGetState 的投影。ElementStateFactory 按基础、类型、处理器组合，同名项由具体处理器覆盖。条件和脚本与其他节点采用相同协议。仅投影授权字段，不传原始配置、画布实例、身份凭证或业务主键，不执行脚本。
- 提问请求中的 pageContext 保留结构、availableDetails 和本轮 ref。另传 pageDetails（ref 对应的全部已授权内容），单项 30 KiB、合计 1 MiB，超限拒绝保存。pageIdentity、pageNodeKeys 用 SHA-256 摘要关联页面和节点，不传原始主键。画布通过 pageState.objectKey 声明稳定对象标识，nlPageAddGraph 第三个参数传入 objectKey 与按节点顺序排列的 nodeKeys。模型先接收结构，再按需读取详情。浏览器内存保存独立详情副本，page_operation 的 read_details 每次按 1 至 16 个引用读取，不支持对象路径或额外查询。快照与每次详情回执各限 32 KiB，图结构超限时报错。表单联动不替换只读快照，结束、停止、切换路由或会话后释放详情。脚本可能包含业务数据，启用前请检查内容。
- 新增分类时，在采集层和 compactPage 注册投影，在 AI 模块实现 IPageStateParser 并注册为 Spring 组件，由 PageStateParserFactory 按 key 发现。解析器校验结构、登记引用并生成无业务值的摘要。复用 read_details 无需新增动作。
- 新操作实现 IPageAction，声明可用条件、参数、执行校验和回执校验，由 PageActionFactory 按 name 发现，并在浏览器端注册处理函数。重复标识启动时报错，未知分类或动作拒绝处理。

### 聊天回答中的页面可视化

需要可视化时，分类解析器通过 presentationHint() 声明输出格式。模型在正文中单独输出语言标记为 `page-view` 的代码块，内容为 `分类键:序号`，例如 `graphs:1`。序号从 1 开始，只能选择本轮中已采集的条目。

展示块首行定位快照，后续行由该分类的可选 `render(options)` 解析。流程图可按节点编号标色，例如

```page-view
graphs:1
red:N3,N7
orange:N5
```

支持 red、orange、green、blue。只接受当前图的节点编号，同一节点以第一条有效标注为准。省略颜色行时沿用默认样式。每个展示块独立渲染，标注不修改画布，也不允许传入任意 CSS 或 Mermaid 指令。

前端在 AI 模块 `pages/topnav/aichat/message/page-views` 中按 key 注册解析器，prepare 只接收该类型的单条快照，返回可交给 TsMarkdownEditor 的 markdown。可选的 matches 用于兼容旧版文本，匹配不确定时保留原文。图由前端根据节点编号和有向边生成 Mermaid，禁止直接拼接未转义的页面标签。展示缓存随消息释放，不写入历史。

### 仪表板组件的只读感知

[DashboardWidgetStateMixin](../../views/pages/dashboard/widget/page-state/dashboard-widget-state-mixin.js) 在组件内局部注册，普通展示页无需声明画布或顺序。按显式顺序或网格的纵横坐标排列，缺少网格时省略位置。只在提问时投影当前活动层，禁读组件整棵子树跳过，弹窗不继承背景图表。

- 系统和 RDM 详情页通过 [dashboardView](../../views/pages/dashboard/widget/page-state/dashboard-view.js) 声明标题、加载状态及画布对象。RDM 按项目、应用和仪表板隔离，等预设参数齐全再挂载。未声明对象时按页面挂载实例临时隔离。组件主键缺失或同画布内重复时仅保留摘要。
- [dashboard-edit](../../views/pages/dashboard/dashboard-edit.vue) 显式声明 `mode: 'readonly'` 和 `chartScope: {editing: true, objectKey, count}`。只有编辑画布使用编辑配置投影，全屏展示不改变策略。组件的 `pageState.order` 只负责排序。
- 普通展示页默认只提供通过检查的展示值、字段标签、时间范围、排序方向、查询上限和刷新间隔。图表组件上的 `pageState.chartPolicy` 或可信组件定义可按下例声明例外。字段必须唯一对应，显示名由业务代码按权限从已加载数据提供。不得直接绑定保存的模板、用户输入或接口原始对象。敏感与禁读规则始终优先。

```js
// teamFieldId 和 teamLabel 只从当前已确认的业务选择中取值。
const pageState = {
  chartPolicy: {
    filters: {
      teamScope: {fieldId: teamFieldId, label: this.$t('page.team'), displayValue: teamLabel, readable: true, displayOnly: true}
    }
  }
};
```

同一活动层的外部表单与图表分别进入 `forms[]` 和 `charts[]`。有独立授权的可写字段时使用 `mixed`，否则为 `readonly`。图表轮次仅装配 `page_operation`，不启用技能、附件、文档、MCP 或额外检索。表单联动只回传更新后的字段，字段失效立即撤销权限。图表及授权明细保持提问时的版本，下轮重新采集。

1. 新增组件时，在[组件策略注册表](../../views/pages/dashboard/widget/page-state/providers/index.js) 复用同类策略，特殊组件可在自身定义提供 `nlPageRead`。由策略返回状态、统计和若干组 `{columns, rows}`，每行只含与列对应的安全展示标量。未注册类型保留位置和类型并标记 `unavailable`。公共层无需判断业务路由或图表类型。
2. 数据来源由 WidgetBase 在原有加载路径记录。只在提问时比对字段、筛选和请求归属。使用渲染结果，禁止重新求值有副作用的聚合、主动查询或添加监听。配置变化即提供最新安全配置，刷新中、请求乱序、失败、示例和空结果都不附旧值。时钟和粒子背景只提供展示用途。
3. 自定义模板先递归复用授权的标准组件，可用 `data-page-group`、`data-page-item`、`data-page-field` 和 `data-page-label` 补充展示文本。隐藏、敏感和禁读字段优先排除。模板、脚本、附件、预设参数、原始响应和业务主键不得传给模型。内部表格和选择器只归属对应的图表，不额外提供表单工具。
4. [图表投影](chart-state.js) 在 `charts[]` 输出临时编号 W1、网格、选中状态、配置和数据状态。只有 `ready` 提供业务摘要。统计按可见系列计算，有可排序日期且最新日期唯一时才提供最新值。明细使用 C1 等引用和连续行号，整行分片，每片至多 30 KiB，与流程图共用 1 MiB 明细和 32 KiB 摘要。超限时同步裁剪引用和身份并标注 `truncated`，最小摘要仍超限则提示用户。
5. 聊天请求上传本轮冻结的授权明细，模型先看摘要，通过 `read_details` 按需阅读。服务端 ChartStateParser 校验范围及列宽，沿用会话版本和指纹机制，历史通过 `read_version` 查看。关闭感知停止新采集。新建与复制的草稿各自隔离。联调前先部署并重启支持 charts 的 AI 后端。

在 neatlogic-web 运行 `node --test src/resources/page-state/__tests__/page-state.test.cjs src/commercial-module/ai/tests/ai-page-tools.test.cjs`。手工核对时，先打开包含动态趋势和静态指标的编辑页，再切换筛选并立即提问，核查旧值被排除。刷新完成后追问，核查新数据和前一轮历史相互独立。
