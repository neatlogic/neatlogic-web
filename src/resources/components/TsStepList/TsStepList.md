### 纵向步骤布局（TsStepList）

只负责步骤编号、连接线、单项折叠及键盘操作，不加载数据或解释业务状态。

参数 | 类型 | 默认值 | 说明
---|---|---|---
`itemList` | Array | `[]` | 原始列表，按传入顺序展示
`itemKey` | String / Function | `id` | 列表项稳定且唯一的键
`value` / `v-model` | String / Number / Array / null | `null` | 单值互斥展开，数组支持同时展开多项，切换时发出 `input`
`canDrag` | Boolean | false | 启用后在序号左侧显示拖拽手柄并通过 `reorder` 返回新列表
`dragOptions` | Array | `[]` | 按列表顺序提供手柄提示 tip 和锁定状态 locked
`highlightedIndexes` | Array | `[]` | 需要高亮的步骤下标，从 0 开始

`actions` 插槽透出 `{ item, index }`，用于在折叠按钮外放置操作按钮。

插槽 `header`、`meta`、`content` 均透出 `{ item, index, isExpanded }`。`meta` 在宽屏右对齐、窄屏换行；`content` 只挂载已展开项，同一键的数据刷新不会重建详情。标题支持鼠标及 Enter / Space 操作，标题插槽应只包含展示内容，避免嵌套交互控件。
