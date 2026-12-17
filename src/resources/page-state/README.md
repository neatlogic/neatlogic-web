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

- 仅活动层中唯一的可编辑表单可寻址。仅支持直接子字段，要求字段声明 `pageState: {includeValue: true, writable: true}`，且快照中 `writable === true`。敏感字段、禁用项和未显示字段不会写入。正式用户页未开放填写。生产环境不注册填写 API。
- 文本、邮箱、电话和多行文本传字符串。开关及直接绑定配置项 value 的枚举插槽使用快照中的 allowedValues，保留数字类型。插槽需另行声明 `pageState.allowedValues`。团队和角色多选使用带前缀的标识数组，如 `{roleUuidList: ['role#实际角色UUID']}`，传空数组清空。未搜索过且不在已选列表的标识可能返回 `search-required`，角色变更还会触发继承权限查询。
- 返回 `{ok, updated, errors, state}`。updated 为已执行变更的字段名，跳过相同值。errors 只提供字段名和错误码。预检失败时整批不写入，写入过程中如果后续字段状态改变或控件报错则停止，已完成项不回滚。state 是 Vue 更新后的活动层快照。
- ok 只表示填写调用成功。控件沿用原有 change 事件，失焦校验、远程校验或授权查询可能尚未完成，可稍后再次调用 `$pageState.getState()`。填写接口不会提交表单。

## AI 侧栏试用

使用已加载页面工具的 AI 后端和支持 Function Calling 的聊天模型。在开发环境打开用户测试页，点击右上角 AI 图标，打开“感知当前页面”。例如发送“把用户名改成张三，设为 VIP，关闭激活，并加入运维部”。测试页仅改动本地表单。用户密码仍需手动输入。

- 新会话默认关闭。开关按租户和会话保存在当前标签页，切换页面会保留开关并作废上一页尚未执行的调用。开启期间，发送消息会携带活动表单的精简状态，包括声明开放的姓名、电话等值。测试时建议使用虚构数据。
- 模型可以调用 `search_options`。底层 `searchOptions(form, field, keyword)` 使用 UserSelect 的检索条件，只支持已开放的团队和角色多选。唯一匹配的标识可供本轮 `fill_form` 使用。多个候选先填写其他字段，再通过聊天按钮追加选择。无匹配时换用更具体的关键词。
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
- 当前支持 TsContain、TsDialog、TsForm、TsFormItem、TsFormInput、TsFormSwitch、UserSelect 和用户管理 CommonAuth。未适配的控件不保证能提取状态。

## 回归检查

在 neatlogic-web 目录运行 `node --test src/resources/page-state/__tests__/*.cjs src/views/pages/framework/users/common/__tests__/*.cjs`。新增组件需覆盖可见性、重复采集、敏感值过滤及未保存输入。
