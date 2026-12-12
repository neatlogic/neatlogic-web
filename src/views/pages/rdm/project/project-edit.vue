<template>
  <Loading v-if="!projectData" :loadingShow="true" type="fix"></Loading>
  <TsContain v-else-if="$AuthUtils.hasRole('PROJECT_MANAGE') || projectData.isOwner || projectData.isLeader">
    <template v-slot:navigation>
      <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
    </template>
    <template v-slot:sider>
      <div style="height: calc(100vh - 205px)" class="pr-md">
        <div class="text-title padding-xs">{{ $t('term.rdm.projectsets') }}</div>
        <ul>
          <li class="text-default overflow radius-sm cursor padding-xs" :class="{ 'bg-selected': currentTab === 'projectinfo' }" @click="currentTab = 'projectinfo'">
            <span>{{ $t('page.basicinfo') }}</span>
          </li>
          <li class="text-default overflow radius-sm cursor padding-xs" :class="{ 'bg-selected': currentTab === 'projectnotify' }" @click="currentTab = 'projectnotify'">
            <span>{{ $t('term.rdm.projectnotification') }}</span>
          </li>
          <!-- <li class="text-default overflow radius-sm cursor padding-xs" :class="{ 'bg-selected': currentTab === 'projectstatus' }" @click="currentTab = 'projectstatus'">
            <span>{{ $t('term.rdm.statussets') }}</span>
          </li>-->
        </ul>
        <div class="text-title padding-xs">
          <div>{{ $t('term.rdm.appsets') }}</div>
          <div class="fz10">{{ $t('term.rdm.dragapp') }}</div>
        </div>
        <draggable
          v-if="selectedAppList && selectedAppList.length > 0"
          tag="ul"
          :list="selectedAppList"
          handle=".tsfont-drag"
          ghost-class="li-active"
          @end="dragEnd"
        >
          <li
            v-for="item in selectedAppList"
            :key="item.id"
            class="text-default overflow radius-sm padding-xs"
            style="position: relative"
            :title="item.name"
            :class="{ 'bg-selected': currentTab === 'app_' + item.name }"
            @click="
              currentTab = 'app_' + item.name;
              appId = null;
              $nextTick(() => {
                appId = item.id;
              });
            "
          >
            <span class="tsfont-drag" style="cursor: move"></span>
            <span class="cursor overflow" style="margin-right: 50px">{{ item.name }}</span>
            <span style="position: absolute; right: 0px">
              <Button size="small" @click.stop="unactiveApp(item.type)">{{ $t('page.disable') }}</Button>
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
              <Button type="success" size="small" @click.stop="activeApp(item.name)">{{ $t('page.enable') }}</Button>
            </span>
          </li>
        </ul>
        <div class="text-title padding-xs">{{ $t('page.others') }}</div>
        <ul>
          <li class="text-default overflow radius-sm cursor padding-xs" :class="{ 'bg-selected': currentTab === 'others' }" @click="currentTab = 'others'">
            <span>{{ $t('page.othersetting') }}</span>
          </li>
        </ul>
      </div>
    </template>
    <template v-slot:content>
      <div v-if="currentTab === 'projectinfo'"><ProjectEdit :id="projectId"></ProjectEdit></div>
      <NotifyPolicySetting v-else-if="currentTab === 'projectnotify'" targetType="project" :targetId="projectId"></NotifyPolicySetting>
      <div v-else-if="currentTab === 'projectstatus'"><ProjectStatus :projectId="projectId"></ProjectStatus></div>
      <div v-else-if="currentTab.startsWith('app_') && appId">
        <AppEditor :projectId="projectId" :appId="appId"></AppEditor>
      </div>
      <div v-else-if="currentTab === 'others'">
        <MoreEdit :projectId="projectId" @close="close"></MoreEdit>
      </div>
    </template>
  </TsContain>
  <div v-else class="auth-container">
    <Alert type="error" style="width: 450px">
      {{ $t('term.rdm.errortip') }}
      <span slot="desc">
        <div>{{ $t('term.rdm.noauthforeditproject') }}</div>
      </span>
    </Alert>
  </div>
</template>

<script>
import draggable from 'vuedraggable';
export default {
  name: '',
  components: {
    draggable,
    ProjectEdit: () => import('./edittab/project-edit.vue'),
    AppEditor: () => import('./edittab/app-editor.vue'),
    MoreEdit: () => import('./edittab/more-edit.vue'),
    ProjectStatus: () => import('./edittab/project-status-edit.vue'),
    NotifyPolicySetting: () => import('./edittab/components/notify-policy-setting.vue')
  },
  // 关联设置跟随侧栏启停实时变化，旧策略还需按应用 ID 回显已停用的目标。
  provide() {
    return {
      getProjectApp: (type, activeOnly) => {
        const apps = activeOnly ? this.selectedAppList : this.projectData?.appList;
        return apps?.find(item => item.type === type);
      }
    };
  },
  data() {
    return {
      projectId: null,
      dialogConfig: {
        type: 'slider',
        maskClose: true,
        isShow: true,
        width: 'huge',
        hasFooter: false
      },
      selectedAppList: [],
      appTypeList: [],
      appId: null,
      projectData: null,
      currentTab: 'projectinfo'
    };
  },
  beforeCreate() {},
  created() {
    this.projectId = Math.floor(this.$route.params['projectId']);
    if (this.$route.query.notifyTargetType === 'project') {
      this.currentTab = 'projectnotify';
    }
    this.getProjectById();
    this.getAppByProjectId();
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
    getProjectById() {
      if (this.projectId) {
        this.$api.rdm.project.getProjectById(this.projectId).then(res => {
          this.projectData = res.Return;
        });
      }
    },
    dragEnd() {
      this.$api.rdm.app
        .updateAppSort({
          projectId: this.projectId,
          appList: this.selectedAppList
        })
        .then(res => {
          if (res.Status == 'OK') {
            this.$Message.success(this.$t('message.updatesuccess'));
          }
        });
    },
    unactiveApp(appType) {
      this.$api.rdm.app.unactiveApp(this.projectId, appType).then(res => {
        if (res.Status === 'OK') {
          this.$Message.success(this.$t('page.unactivesuccess'));
          this.getAppByProjectId();
        }
      });
    },
    activeApp(appType) {
      this.$api.rdm.app.activeApp(this.projectId, appType).then(res => {
        if (res.Status === 'OK') {
          this.$Message.success(this.$t('page.activesucess'));
          this.getAppByProjectId();
        }
      });
    },
    getAppByProjectId() {
      if (this.projectId) {
        this.$api.rdm.project.getAppByProjectId(this.projectId, { isActive: 1 }).then(res => {
          this.selectedAppList = res.Return;
          this.openNotifyTarget();
        });
      }
    },
    openNotifyTarget() {
      if (this.$route.query.notifyTargetType !== 'app' || !this.$route.query.notifyTargetId) {
        return;
      }
      const targetId = Number(this.$route.query.notifyTargetId);
      const targetApp = this.selectedAppList.find(item => item.id === targetId);
      if (targetApp) {
        this.currentTab = 'app_' + targetApp.name;
        this.appId = targetApp.id;
      } else {
        this.currentTab = 'app_notify_target';
        this.appId = targetId;
      }
    },
    getAllAppTypeList() {
      this.$api.rdm.app.getAllAppTypeList().then(res => {
        this.appTypeList = res.Return;
      });
    },
    close() {
      this.$emit('close');
    }
  },
  filter: {},
  computed: {
    unSelectedAppList() {
      return this.appTypeList.filter(d => {
        return !this.selectedAppList.find(dd => d.name == dd.type);
      });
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
.auth-container {
  height: calc(100vh - 50px);
  display: flex;
  justify-content: center;
  align-items: center;
}
</style>
