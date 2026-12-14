<template>
  <TsContain>
    <template v-slot:navigation>
      <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
    </template>
    <template v-slot:topLeft>
      <TsFormInput v-model="templateData.name" border="border" :maxlength="50"></TsFormInput>
    </template>
    <template v-slot:topRight>
      <div class="action-group">
        <div class="action-item"><TsFormSwitch
          v-model="templateData.isActive"
          :trueValue="1"
          :falseValue="0"
          :showStatus="true"
          :trueText="$t('page.isactived')"
          :falseText="$t('page.ban')"
        ></TsFormSwitch></div>
        <span v-if="templateData.id && canSync" class="action-item tsfont-change" @click="syncMode = 'projects'">{{ $t('term.rdm.templatesync.title') }}</span>
        <span v-if="templateData.id && canSync" class="action-item tsfont-time" @click="syncMode = 'tasks'">{{ $t('term.rdm.templatesync.tasks') }}</span>
        <div class="action-item">
          <Button type="primary" :disabled="!!syncMode" @click="saveTemplate()">{{ $t('page.save') }}</Button>
        </div>
      </div>
    </template>
    <template v-slot:sider>
      <div style="height: calc(100vh - 205px)" class="pr-md">
        <div class="text-title padding-xs">{{ $t('term.rdm.projectsets') }}</div>
        <ul>
          <li class="text-default overflow radius-sm cursor padding-xs" :class="{ 'bg-selected': currentTab === 'projectnotify' }" @click="currentTab = 'projectnotify'">
            {{ $t('term.rdm.projectnotification') }}
          </li>
        </ul>
        <div class="text-title padding-xs">
          <div>{{ $t('term.rdm.appsets') }}</div>
          <div class="fz10">{{ $t('term.rdm.dragapp') }}</div>
        </div>
        <draggable
          v-if="templateData && templateData.appTypeList && templateData.appTypeList.length > 0"
          tag="ul"
          :list="templateData.appTypeList"
          handle=".tsfont-drag"
          ghost-class="li-active"
        >
          <li
            v-for="item in templateData.appTypeList"
            :key="item.appType"
            class="text-default overflow radius-sm padding-xs"
            style="position: relative"
            :title="item.appTypeName"
            :class="{ 'bg-selected': currentTab === 'app_' + item.appType }"
            @click="
              currentTab = 'app_' + item.appType;
              currentAppType = null;
              $nextTick(() => {
                currentAppType = item;
              });
            "
          >
            <span class="tsfont-drag" style="cursor: move"></span>
            <span class="cursor overflow" style="margin-right: 50px">{{ item.appTypeName }}</span>
            <span style="position: absolute; right: 0px">
              <Button size="small" @click.stop="unactiveApp(item.appType)">{{ $t('page.disable') }}</Button>
            </span>
          </li>
        </draggable>
        <ul>
          <li
            v-for="(item, index) in unSelectedAppList"
            :key="index"
            style="position: relative"
            class="text-default overflow radius-sm padding-xs"
          >
            <span class="tsfont-fullscreen text-grey overflow" style="margin-right: 50px">{{ item.label }}</span>
            <span style="position: absolute; right: 0px">
              <Button type="success" size="small" @click.stop="activeApp(item)">{{ $t('page.enable') }}</Button>
            </span>
          </li>
        </ul>
      </div>
    </template>
    <template v-slot:content>
      <NotifyPolicySetting v-if="currentTab === 'projectnotify'" targetType="project" :templateTarget="templateData"></NotifyPolicySetting>
      <div v-else-if="currentTab.startsWith('app_') && currentAppType">
        <AppEditor :key="currentAppType.appType" :appType="currentAppType" :appTypeList="templateData.appTypeList"></AppEditor>
      </div>
      <TemplateSync
        v-if="syncMode"
        :mode="syncMode"
        :templateId="templateData.id"
        :draft="syncMode === 'save' ? templateData : null"
        @close="syncMode = ''"
        @saveOnly="saveOnly"
        @saved="getProjectTemplateById"
      ></TemplateSync>
    </template>
  </TsContain>
</template>

<script>
import draggable from 'vuedraggable';
import { notifyEventRequestFailure } from '@/views/pages/rdm/project/edittab/event-capability';
export default {
  name: '',
  components: {
    draggable,
    TemplateSync: () => import('@/views/pages/rdm/template/sync/template-sync.vue'),
    NotifyPolicySetting: () => import('@/views/pages/rdm/project/edittab/components/notify-policy-setting.vue'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    AppEditor: () => import('@/views/pages/rdm/template/template-app-editor.vue'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch')
  },
  data() {
    return {
      syncMode: '',
      templateId: null,
      dialogConfig: {
        type: 'slider',
        maskClose: true,
        isShow: true,
        width: 'huge',
        hasFooter: false
      },
      templateData: { appTypeList: [] },
      selectedAppList: [],
      appTypeList: [],
      currentAppType: null,
      currentTab: ''
    };
  },
  beforeCreate() {},
  created() {
    this.templateId = Math.floor(this.$route.params['templateId']);
    this.getProjectTemplateById();
    this.getAllAppTypeList();
  },
  beforeMount() {},
  mounted() {},
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    activeApp(appType) {
      this.templateData.appTypeList.push({
        appType: appType.name,
        appTypeName: appType.label,
        config: {
          statusList: [],
          statusRelList: [],
          attrList: []
        }
      });
    },
    unactiveApp(appType) {
      const index = this.templateData.appTypeList.findIndex(d => d.appType === appType);
      if (index >= 0) {
        this.templateData.appTypeList.splice(index, 1);
        if (this.currentAppType && this.currentAppType.appType === appType) {
          this.currentAppType = null;
          this.currentTab = 'projectnotify';
        }
      }
    },
    getAllAppTypeList() {
      this.$api.rdm.app.getAllAppTypeList().then(res => {
        this.appTypeList = res.Return;
      });
    },
    getProjectTemplateById() {
      if (this.templateId) {
        this.$api.rdm.projecttemplate.getProjectTemplateById(this.templateId).then(res => {
          this.templateData = res.Return;
          // 同步保存后重新绑定正在编辑的应用，避免保留旧草稿引用。
          if (this.currentAppType) {
            this.currentAppType = this.templateData.appTypeList.find(item => item.appType === this.currentAppType.appType);
          }
          // 依赖列表跳转按应用类型定位，应用未启用时仍可查看项目通知。
          const query = this.$route.query;
          if (query.notifyTargetType === 'app') {
            this.currentAppType = this.templateData.appTypeList.find(item => item.appType === query.appType);
          }
          this.currentTab = this.currentAppType ? 'app_' + this.currentAppType.appType : 'projectnotify';
        });
      } else {
        this.currentTab = 'projectnotify';
      }
    },
    // 服务端重新判断待补齐状态。只更新提交后没有再次编辑的事件树，避免覆盖新草稿。
    async refreshEvents(snapshots) {
      const res = await this.$api.rdm.projecttemplate.getProjectTemplateById(this.templateId);
      const apps = res.Return?.appTypeList || [];
      snapshots.forEach(({ app, events }) => {
        if (events !== app.config.eventList) return;
        const saved = apps.find(item => item.appType === app.appType);
        if (saved?.config?.eventList) this.$set(app.config, 'eventList', saved.config.eventList);
      });
    },
    // 编辑中授权失效时，重新确认后关闭事件入口，普通配置可再次保存。
    async checkEventAccess() {
      const res = await this.$api.rdm.eventCapability.getCapability();
      if (res.Return?.available !== false) return;
      notifyEventRequestFailure();
      this.templateData.appTypeList.forEach(app => {
        if (app.config) this.$delete(app.config, 'eventList');
      });
      this.$Message.warning(this.$t('term.rdm.eventaccesslost'));
    },
    saveTemplate() {
      if (!this.templateData.appTypeList || this.templateData.appTypeList.length == 0) {
        this.$Message.info(this.$t('term.rdm.pleaseactiveapp'));
        return;
      }
      if (this.templateData.id && this.canSync) {
        this.syncMode = 'save';
        return;
      }
      this.saveOnly();
    },
    // 仅保存和同步提交是互斥的持久化入口。
    saveOnly() {
      this.syncMode = '';
      const snapshots = this.templateData.appTypeList.filter(app => app.config?.eventList).map(app => ({ app, events: app.config.eventList }));
      this.$api.rdm.projecttemplate.saveProjectTemplate(this.templateData).then(res => {
        if (res.Status == 'OK') {
          this.$Message.success(this.$t('message.savesuccess'));
          if (!this.templateId) {
            this.templateId = res.Return;
            this.$set(this.templateData, 'id', res.Return);
            this.$router.push({ path: '/template-edit/' + res.Return });
          }
          if (snapshots.some(item => item.events.length)) this.refreshEvents(snapshots);
        } else if (snapshots.length) {
          this.checkEventAccess();
        }
      }, () => {
        if (snapshots.length) this.checkEventAccess();
      });
    },
    close() {
      this.$emit('close');
    }
  },
  filter: {},
  computed: {
    canSync() {
      return this.$AuthUtils.hasRole('PROJECT_TEMPLATE_MANAGE');
    },
    unSelectedAppList() {
      if (this.templateData && this.templateData.appTypeList) {
        return this.appTypeList.filter(d => {
          return !this.templateData.appTypeList.find(dd => d.name == dd.appType);
        });
      } else {
        return this.appTypeList;
      }
    }
  },
  watch: {}
};
</script>
<style lang="less" scoped>
.titlelistBox {
  margin-bottom: 14px;
}
.treeTitle {
  padding-left: 16px;
  font-size: 12px;
  margin-bottom: 4px;
}
.treeList {
  font-size: 13px;
  font-weight: 400;
  min-width: 130px;
  height: 32px;
  line-height: 32px;
  cursor: pointer;
  span {
    padding-left: 10px;
  }
}
// .bg-block {
//   border-radius: 6px;
// }
.tsbg-block {
  border-radius: 6px;
}
</style>
