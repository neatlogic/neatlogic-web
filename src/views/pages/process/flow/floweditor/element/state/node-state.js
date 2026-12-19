import { safeDisplayText } from '@/resources/page-state/display-policy.js';
import { sensitive } from '@/resources/page-state/visible-text.js';

// 规则和脚本里的业务标识也不能绕过快照编号映射。
export function safeText(value, script = false) {
  if (typeof value !== 'string' || sensitive.test(value) || /[a-f\d]{8}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{4}-?[a-f\d]{12}|\bBearer\s+|-----BEGIN |\b(?:authorization|access[_-]?key|cookie)\b/i.test(value)) return '';
  return script ? value : safeDisplayText(value);
}

// 开关有三态，null 表示未记录。
function flag(value) {
  if ([true, 1, '1'].includes(value)) return true;
  if ([false, 0, '0'].includes(value)) return false;
  return null;
}

// 只允许标量，避免配置对象被隐式展开。
function scalar(value) {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  return safeText(value) || null;
}

// 引用未解析时不返回原始字段标识。
function fieldRef(fields, id) {
  if (!id) return {configured: false};
  const field = fields.get(id);
  return {configured: true, label: safeText(field?.label) || null};
}

// 基础标识由工厂独立生成，扩展只允许写入 details。
export const baseState = {
  nlPageGetState({id, name, type, handler, selected}) {
    return {id, name: safeText(name), type: safeText(type), handler: safeText(handler), selected, details: {}};
  }
};

// 直接入边与出边保留各自方向，不递归展开回路。
function connections({sources, targets}) {
  return {sources, targets, incomingCount: sources.length, outgoingCount: targets.length};
}

export const startState = {
  key: 'connections',
  nlPageGetState({targets}) {
    return {targets, outgoingCount: targets.length};
  }
};
export const endState = {
  key: 'connections',
  nlPageGetState({sources}) {
    return {sources, incomingCount: sources.length};
  }
};
export const convergeState = {key: 'connections', nlPageGetState: connections};

// 只投影已配置的分派方式，不传具体人员、组织和策略参数。
export const assignmentState = {
  key: 'assignment',
  nlPageGetState({config: {workerPolicyConfig: policy}}) {
    if (!policy) return null;
    const strategies = (policy.policyList || []).filter(item => flag(item.isChecked)).map(item => safeText(item.type));
    return {strategies, hasDefaultWorker: !!policy.defaultWorker};
  }
};

// 通知策略只保留显示名与配置状态。
export const notificationState = {
  key: 'notification',
  nlPageGetState({config: {notifyPolicyConfig: policy}}) {
    if (!policy) return null;
    return {configured: !!policy.policyId, custom: flag(policy.isCustom), name: safeText(policy.policyName) || null};
  }
};

// 类型定义只补充通用处理面板独有的配置，避免向插件节点套用这些开关。
export const processState = {
  key: 'processing',
  nlPageGetState({handler, config}) {
    if (handler !== 'omnipotent') return null;
    return {
      autoComplete: flag(config.autoComplete),
      autoApproval: flag(config.autoApproval),
      enableReapproval: flag(config.enableReapproval),
      taskPolicyCount: config.taskConfig?.idList?.length ?? null
    };
  }
};

// 从已经加载的表单元数据解析时间字段。
export const timerState = {
  key: 'timer',
  nlPageGetState({config, fields}) {
    return fieldRef(fields, config.attributeUuid);
  }
};

// 请求头、参数、模板和回调报文不属于节点状态。
export const automaticState = {
  key: 'automatic',
  nlPageGetState({config: {automaticConfig: settings}}) {
    if (!settings) return {configured: false};
    const {timeWindowConfig: window, requestConfig: request, callbackConfig: callback} = settings;
    return {
      timeWindow: window ? {startTime: scalar(window.startTime), endTime: scalar(window.endTime)} : null,
      request: {configured: !!request?.integrationUuid, failPolicy: scalar(request?.failPolicy)},
      callback: callback ? {type: scalar(callback.type), integrationConfigured: !!callback.config?.integrationUuid, interval: scalar(callback.config?.interval)} : null
    };
  }
};

// 两种作业使用同一个策略投影，避免读取执行目标、参数和脚本。
function jobPolicy(job) {
  return {configured: !!job, failPolicy: scalar(job?.failPolicy), configCount: job?.configList?.length ?? null};
}
export const autoexecState = {
  key: 'autoexec',
  nlPageGetState({config}) {
    return jobPolicy(config.autoexecConfig);
  }
};
export const createJobState = {
  key: 'createJob',
  nlPageGetState({config}) {
    return {...jobPolicy(config.createJobConfig), mobile: flag(config.isAllowProcessOnMobile)};
  }
};

// 只列出已配置的文案，不向外发送动作参数。
export const eventState = {
  key: 'event',
  nlPageGetState({config}) {
    return {
      enableReapproval: flag(config.enableReapproval),
      actionCount: config.actionConfig?.actionList?.length ?? null,
      statuses: config.customStatusList?.map(item => safeText(item.value)).filter(Boolean) ?? null,
      buttons: config.customButtonList?.map(item => safeText(item.value)).filter(Boolean) ?? null
    };
  }
};

// 变更创建只报告要求和模板存在性，不读取模板内容。
export const changeCreateState = {
  key: 'changeCreate',
  nlPageGetState({config}) {
    return {
      contentEnabled: flag(config.isNeedContent), attachmentsEnabled: flag(config.isNeedUploadFile),
      required: flag(config.isRequired), hasReplyTemplate: !!config.commentTemplateId, mobile: flag(config.isAllowProcessOnMobile)
    };
  }
};

// 关联变更用图内编号表示，未配置和关联失效分别表示。
export const changeHandleState = {
  key: 'changeHandle',
  nlPageGetState({config, ids}) {
    return {configured: !!config.linkedChange, linkedChange: ids.get(config.linkedChange) || null, whenChangeStepUserVisible: scalar(config.whenChangeStepUserVisible)};
  }
};

// 配置项同步可能绑定多个字段，保留整体数量和可解析名称。
export const ciSyncState = {
  key: 'ciSync',
  nlPageGetState({config, fields}) {
    const list = config.handlerList || [];
    return {count: list.length, labels: list.map(id => fieldRef(fields, id).label).filter(Boolean)};
  }
};
