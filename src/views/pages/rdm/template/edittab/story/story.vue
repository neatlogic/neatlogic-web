<template>
  <div>
    <Tabs v-model="currentTab">
      <TabPane :label="$t('term.rdm.attributesetting')" name="attr" class="pl-md">
        <AttrEdit v-if="currentTab === 'attr'" :appType="appType"></AttrEdit>
      </TabPane>
      <TabPane :label="$t('term.rdm.statussets')" name="objectstatus" class="pl-md">
        <AppStatus v-if="currentTab === 'objectstatus'" :templateConfig="appType.config"></AppStatus>
      </TabPane>
      <TabPane
        v-if="relation"
        :label="$t('term.rdm.relationsetting')"
        name="relstrategy"
        class="pl-md"
      >
        <RelStrategyEdit
          v-if="currentTab === 'relstrategy'"
          :appData="appType"
          :templateAppList="appTypeList"
          toAppType="testcase"
          :relType="relation.relType"
          :label="$t(relation.label)"
        ></RelStrategyEdit>
      </TabPane>
      <TabPane :label="$t('page.noticesetting')" name="notify" class="pl-md">
        <NotifyPolicySetting v-if="currentTab === 'notify'" targetType="app" :templateTarget="appType"></NotifyPolicySetting>
      </TabPane>
      <TabPane
        v-if="eventSettingComponent"
        :label="$t('term.rdm.eventsetting')"
        name="event"
        class="pl-md"
      >
        <component
          :is="eventSettingComponent"
          v-if="currentTab === 'event'"
          :key="appType.appType"
          :templateApp="appType"
        ></component>
      </TabPane>
    </Tabs>
  </div>
</template>
<script>
import { SettingBase } from '@/views/pages/rdm/project/edittab/base-setting';
// 需求和测试计划共用模板编辑页，两种来源分别对应不同的关联类型。
const relations = {
  story: { relType: 'relative', label: 'term.rdm.storyreltestcase' },
  testplan: { relType: 'extend', label: 'term.rdm.testplanreltestcase' }
};
export default {
  name: '',
  components: {
    NotifyPolicySetting: () => import('@/views/pages/rdm/project/edittab/components/notify-policy-setting.vue'),
    AttrEdit: () => import('@/views/pages/rdm/template/edittab/components/attr-edit.vue'),
    RelStrategyEdit: () => import('@/views/pages/rdm/project/edittab/components/rel-strategy-edit.vue'),
    AppStatus: () => import('@/views/pages/rdm/project/edittab/components/app-status-edit.vue')
  },
  extends: SettingBase,
  props: {
    appType: { type: Object },
    appTypeList: { type: Array, default: () => [] }
  },
  data() {
    return {
      currentTab: 'attr'
    };
  },
  // 旧模板可能缺少应用配置或其中某类列表，初始化后由模板页面统一保存。
  created() {
    const query = this.$route?.query;
    if (query?.notifyTargetType === 'app' && query.appType === this.appType.appType) {
      this.currentTab = 'notify';
    }
    if (!this.appType.config) {
      this.$set(this.appType, 'config', {});
    }
    ['attrList', 'statusList', 'statusRelList'].forEach(key => {
      if (!this.appType.config[key]) {
        this.$set(this.appType.config, key, []);
      }
    });
  },
  computed: {
    // 只有支持配置关联策略的应用才显示页签。
    relation() {
      return relations[this.appType.appType];
    }
  }
};
</script>
