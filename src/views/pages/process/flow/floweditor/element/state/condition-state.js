import { safeText } from './node-state.js';
import { sensitive } from '@/resources/page-state/visible-text.js';

// 逻辑关系按相邻条件顺序读取，缺失关系不能默认解释为与。
function joins(list, size) {
  return Array.from({length: Math.max(size - 1, 0)}, (_, index) => {
    const join = list?.[index]?.joinType;
    return ['and', 'or'].includes(join) ? join : null;
  });
}

// 草稿只在本地比较业务字段，忽略组件临时编号、选项缓存和展开状态。
function comparable(rule) {
  const groups = rule.type === 'optional' ? rule.conditionGroupList || [] : [];
  return JSON.stringify({
    type: rule.type,
    targets: [...(rule.targetStepList || [])].sort(),
    joins: joins(rule.conditionGroupRelList, groups.length),
    groups: groups.map(group => ({
      joins: joins(group.conditionRelList, group.conditionList.length),
      items: group.conditionList.map(item => item.type === 'custom' ? ['script', item.expression]
        : [item.name || '', item.expression || '', item.isShowConditionValue === 0 ? null : item.valueList ?? ''])
    }))
  });
}

// 目标与触发方式在规则确认时才写入 editRuleConfig，因此比较时直接读表单项。
function nlPageRulePending(panel) {
  if (!panel?.ruleModel) return false;
  const initial = {type: 'optional', targetStepList: [], conditionGroupList: [{conditionList: [{}]}]};
  const confirmed = panel.ruleIndex == null ? initial : panel.moveonConfigList[panel.ruleIndex];
  const draft = {...panel.editRuleConfig};
  for (const item of panel.$refs?.mainRule?.itemList || panel.ruleFormData || []) {
    if (item.name === 'type' || item.name === 'targetStepList') draft[item.name] = item.value;
  }
  return !confirmed || comparable(confirmed) !== comparable(draft);
}

// 仅允许标量及标量列表；复杂对象、凭证和未解析的原始标识不会回传。
function valueOfCondition(value) {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value === '') return '';
  return safeText(value) || null;
}

// 普通条件按已加载的字段及运算符字典补充显示名。脚本保留原文和换行，永远不执行。
function describeCondition(item, fields) {
  if (item.type === 'custom') {
    const script = safeText(item.expression, true);
    return script.trim() ? {type: 'script', script} : {type: 'script', unavailable: true};
  }
  const field = fields.get(item.name);
  const label = field?.label || item.name;
  if (sensitive.test([label, item.name, field?.handler, field?.config?.type].join(' '))) return {type: 'field', unavailable: true};
  const expression = field?.expressionList?.find(option => option.expression === item.expression);
  const result = {
    type: 'field',
    field: safeText(label) || null,
    operator: safeText(expression?.expressionName || item.expression) || null
  };
  if (item.isShowConditionValue !== 0) {
    result.values = Array.isArray(item.valueList) ? item.valueList.map(valueOfCondition) : valueOfCondition(item.valueList);
  }
  return result;
}

// 面板已确认的规则比画布配置更新。各目标独立映射，失效目标保留空位。
export const conditionState = {
  key: 'rules',
  nlPageGetState({config, ids, fields}) {
    return (config.moveonConfigList || []).map(rule => {
      const groups = rule.type === 'optional' ? rule.conditionGroupList || [] : [];
      return {
        type: safeText(rule.type),
        targets: (rule.targetStepList || []).map(id => ids.get(id) || null),
        joins: joins(rule.conditionGroupRelList, groups.length),
        groups: groups.map(group => ({
          joins: joins(group.conditionRelList, group.conditionList.length),
          conditions: group.conditionList.map(item => describeCondition(item, fields))
        }))
      };
    });
  }
};

// 只提供已经在规则窗口确认的列表，不让草稿进入采集链路。
export const conditionPanelStateMixin = {
  methods: {
    nlPageGetConfirmedState() {
      return {
        nodeId: this.nodeConfig?.uuid,
        config: {moveonConfigList: this.moveonConfigList},
        fields: this.formAttrList,
        pendingChanges: nlPageRulePending(this)
      };
    }
  }
};
