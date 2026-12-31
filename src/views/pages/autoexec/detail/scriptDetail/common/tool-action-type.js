// 操作类型属于工具，未声明的老数据按操作类显示和保存。
export function actionTypeLabel(vm, type) {
  return type === 'readonly' ? vm.$t('term.autoexec.actionreadonly') : vm.$t('term.autoexec.actionmodify');
}

// 新建、复制和编辑基本信息共用同一组取值。工具库分类由注册端维护。
export function actionTypeField(vm, disabled = false) {
  return {
    type: 'select',
    name: 'actionType',
    label: vm.$t('term.autoexec.actiontype'),
    value: 'autoexec',
    width: '100%',
    clearable: false,
    transfer: true,
    disabled,
    validateList: ['required'],
    dataList: ['autoexec', 'readonly'].map(value => ({ value, text: actionTypeLabel(vm, value) }))
  };
}
