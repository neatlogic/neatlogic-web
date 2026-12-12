<template>
  <Tabs value="notify">
    <TabPane :label="$t('page.noticesetting')" name="notify" class="pl-md">
      <NotifyPolicySetting targetType="app" :templateTarget="appType"></NotifyPolicySetting>
    </TabPane>
  </Tabs>
</template>
<script>
// 迭代不支持工作项的属性和状态编辑，仅复用应用通知设置。
export default {
  name: 'RdmTemplateIterationEditor',
  components: {
    NotifyPolicySetting: () => import('@/views/pages/rdm/project/edittab/components/notify-policy-setting.vue')
  },
  props: {
    appType: { type: Object, required: true },
    appTypeList: { type: Array }
  }
};
</script>
