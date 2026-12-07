<template>
  <div class="user_setting mt-md">
    <TsContain hideHeader>
      <template v-slot:content>
        <div class="user_content">
          <Tabs
            v-model="paneName"
            :name="userSettingTabsName"
            @on-click="changePane"
          >
            <TabPane :label="$t('page.basicinfo')" name="usersetting" :tab="userSettingTabsName">
              <TsForm ref="usersetting" v-model="formValue" :itemList="formSetting">
                <template v-slot:avatar>
                  <AvatarSetting class="avatar-upload" @change="changeAvatar">
                    <TsAvatar
                      v-bind="userInfo"
                      :avatar="formValue.avatar"
                      size="72"
                      class="avatar"
                      :data-content="$t('term.framework.changeavatar')"
                    ></TsAvatar>
                  </AvatarSetting>
                </template>
                <template v-slot:roleUuidList>
                  <div>
                    <Tag v-for="(item, index) in userInfo.roleList" :key="index" class="ivu-tag">{{ item.description }}</Tag>
                  </div>
                </template>
                <template v-slot:teamRoleList>
                  <span v-for="team in teamRoleList" :key="team.id">
                    <Poptip trigger="hover" placement="right-start">
                      <Tag class="ivu-tag">{{ team.name }}</Tag>
                      <div slot="content">
                        <div v-for="(item, index) in team.teamList" :key="index">
                          <p v-if="item.name && item.childrenTeamName">
                            {{ item.name }}
                            <span class="tsfont-arrow-right"></span>
                            {{ item.childrenTeamName }}
                          </p>
                          <p v-else>{{ item.name || item.childrenTeamName }}</p>
                        </div>
                      </div>
                    </Poptip>
                  </span>
                </template>
                <template v-slot:token>
                  <div>
                    <span class="mr-md">{{ userToken }}</span>
                    <span>
                      <Button size="small" type="default" @click="resetCurrentUserToken()">{{ $t('page.recreate') }}</Button>
                    </span>
                  </div>
                </template>
                <template v-slot:teamList>
                  <div v-if="userInfo?.teamList?.length > 0">
                    <Tag v-for="item in userInfo.teamList" :key="item.uuid" class="ivu-tag">{{ item.name }}</Tag>
                  </div>
                </template>
                <template v-slot:userAuthList>
                  <div v-if="userAuthList?.length > 0">
                    <Tag v-for="(item, index) in userAuthList.slice(0, 5)" :key="index" class="ivu-tag">
                      <span>{{ item.authName }}</span>
                    </Tag>
                    <span v-if="userAuthList.length > 5" class="tsfont-option-horizontal text-href" @click.stop="openViewAuthorizationDialog">{{ $t('page.viewall') }}</span>
                  </div>
                </template>
              </TsForm>
              <Button class="save" type="primary" @click="save()">{{ $t('page.save') }}</Button>
            </TabPane>
            <TabPane :label="$t('term.framework.modifypwd')" name="password" :tab="userSettingTabsName">
              <PasswordSetting></PasswordSetting>
            </TabPane>
            <TabPane :label="$t('term.framework.custom')" name="convenience" :tab="userSettingTabsName">
              <TsContain
                v-if="paneName === 'convenience'"
                :siderWidth="240"
                :isSiderHide="personalizationSiderHidden"
                enableCollapse
                @toggleSiderHide="personalizationSiderHidden = $event"
              >
                <template v-slot:sider>
                  <nav v-show="!personalizationSiderHidden" class="personalization-nav" :aria-label="$t('term.framework.custom')">
                    <button
                      v-for="section in personalizationSections"
                      :key="section.name"
                      type="button"
                      class="personalization-link text-action"
                      :class="{ 'is-active': personalizationSection === section.name }"
                      :aria-current="personalizationSection === section.name ? 'true' : null"
                      @click="changePersonalizationSection(section.name)"
                    ><span class="module-index-name">{{ $t(section.label) }}</span></button>
                  </nav>
                </template>
                <template v-slot:content>
                  <section class="personalization-content" :class="{ 'ml-md': !personalizationSiderHidden }">
                    <div v-show="personalizationSection === 'popup'">
                      <PopupSettings />
                    </div>
                    <div v-show="personalizationSection === 'module'">
                      <DefaultpageManage v-if="visitedPersonalizationSections.includes('module')" />
                    </div>
                    <div v-show="personalizationSection === 'timezone'">
                      <TimezoneSettings v-if="visitedPersonalizationSections.includes('timezone')" :active="personalizationSection === 'timezone'" />
                    </div>
                  </section>
                </template>
              </TsContain>
            </TabPane>
            <TabPane
              v-for="tab in userSettingTabList"
              :key="tab.name"
              :label="tab.labelKey ? $t(tab.labelKey) : tab.label"
              :name="tab.name"
              :tab="userSettingTabsName"
            >
              <component
                :is="tab.component"
                v-if="paneName === tab.name"
              ></component>
            </TabPane>
            <TabPane
              v-if="canShow"
              :label="$t('term.framework.missionauth')"
              name="task"
              :tab="userSettingTabsName"
            >
              <TaskAuthorization></TaskAuthorization>
            </TabPane>
          </Tabs>
        </div>
      </template>
    </TsContain>
    <ViewAuthorizationDialog v-if="isShowAuthDialog" :userAuthList="userAuthList || []" @close="closeViewAuthorizationDialog"></ViewAuthorizationDialog>
  </div>
</template>

<script>
import TsForm from '@/resources/plugins/TsForm/TsForm';
import TaskAuthorization from './user-setting-task-authorization';
import AvatarSetting from './user-setting-avatar';
import TsAvatar from 'components/TsAvatar/TsAvatar';
import ComponentManager from '@/resources/import/component-manager.js';
export default {
  name: 'UserSetting',
  components: {
    TsForm,
    DefaultpageManage: () => import('./user-setting-defaultpage-manage.vue'),
    PopupSettings: () => import('./user-setting-popup.vue'),
    TimezoneSettings: () => import('./user-setting-timezone.vue'),
    TaskAuthorization,
    AvatarSetting,
    TsAvatar,
    ViewAuthorizationDialog: () => import('./user-setting-view-authorization-dialog.vue'),
    PasswordSetting: () => import('./user-setting-password.vue')
  },
  data() {
    const personalizationSection = this.$route.query.personalizationSection === 'timezone' ? 'timezone' : 'popup';
    return {
      userSettingTabsName: `userSettingTabs-${this.$utils.setUuid()}`,
      userSettingTabList: (ComponentManager.getComponent('userSettingTab') || []).filter(tab => tab && tab.name && tab.component),
      personalizationSection,
      personalizationSiderHidden: false,
      visitedPersonalizationSections: [personalizationSection],
      personalizationSections: [
        { name: 'popup', label: 'term.framework.popupalert' },
        { name: 'module', label: 'page.defaultmodule' },
        { name: 'timezone', label: 'term.framework.personalization.settimezone' }
      ],
      formValue: {},
      userInfo: {},
      userToken: '', //用户令牌
      teamRoleList: [],
      paneName: this.$route.query.paneName || 'usersetting',
      formSetting: [
        {
          type: 'slot',
          name: 'avatar',
          label: this.$t('page.avatar'),
          labelAlign: 'center'
        },
        {
          type: 'text',
          name: 'uuid',
          readonly: true,
          disabled: true,
          isHidden: true,
          placeholder: '',
          width: 250,
          label: 'uuid'
        },
        {
          type: 'text',
          name: 'userId',
          readonly: true,
          disabled: true,
          isHidden: false,
          placeholder: '',
          width: 250,
          label: this.$t('page.userid')
        },
        {
          type: 'text',
          name: 'userName',
          readonly: false,
          disabled: false,
          isHidden: false,
          placeholder: '',
          maxlength: 50,
          width: 250,
          label: this.$t('page.username'),
          validateList: [{ name: 'required', message: this.$t('form.placeholder.pleaseinput', { target: this.$t('page.username') }) }, { name: 'name-special' }]
        },
        {
          type: 'tel',
          name: 'phone',
          readonly: false,
          disabled: false,
          isHidden: false,
          placeholder: '',
          maxlength: 11,
          width: 250,
          label: this.$t('page.phone'),
          validateList: [{ name: 'phone', message: this.$t('message.pleaseentertruetarget', { target: this.$t('page.phonenumber') }) }]
        },
        {
          type: 'email',
          name: 'email',
          readonly: false,
          disabled: false,
          isHidden: false,
          placeholder: '',
          maxlength: 50,
          width: 250,
          label: this.$t('page.email'),
          validateList: [{ name: 'mail', message: this.$t('message.pleaseentertruetarget', { target: this.$t('page.email') }) }]
        },
        {
          type: 'slot',
          label: this.$t('page.group'),
          name: 'teamList'
        },
        {
          type: 'slot',
          label: this.$t('page.role'),
          name: 'roleUuidList'
        },
        {
          type: 'slot',
          label: this.$t('term.framework.grouprole'),
          name: 'teamRoleList'
        },
        {
          type: 'slot',
          label: this.$t('page.authority'),
          name: 'userAuthList'
        },
        {
          type: 'slot',
          label: this.$t('term.framework.token'),
          name: 'token'
        },
        {
          type: 'text',
          name: 'serverId',
          readonly: true,
          disabled: true,
          isHidden: false,
          placeholder: '',
          width: 250,
          label: this.$t('page.serverid')
        }
      ],
      isShowAuthDialog: false
    };
  },

  created() {
    this.normalizePaneName(this.paneName);
    this.getCurrentUserToken();
    this.getUserInfo();
  },
  methods: {
    // 保存可能整页刷新，在地址中保留时区子页便于核对生效结果。
    changePersonalizationSection(section) {
      this.personalizationSection = section;
      const routeSection = section === 'timezone' ? section : undefined;
      if (this.$route.query.personalizationSection !== routeSection) {
        this.$router.replace({query: {...this.$route.query, personalizationSection: routeSection}});
      }
    },
    normalizePaneName(paneName) {
      const basePaneNameList = ['usersetting', 'password', 'convenience', 'task'];
      const extensionPaneNameList = this.userSettingTabList.map(tab => tab.name);
      if (basePaneNameList.includes(paneName) || extensionPaneNameList.includes(paneName)) {
        this.paneName = paneName;
        return;
      }
      this.paneName = 'usersetting';
      if (this.$route.query.paneName !== 'usersetting') {
        this.$router.replace({
          name: 'user-setting',
          query: {
            ...this.$route.query,
            paneName: 'usersetting'
          }
        });
      }
    },
    changePane(paneName) {
      if (this.$route.query.paneName === paneName) {
        return;
      }
      this.$router.push({
        name: 'user-setting',
        query: {
          ...this.$route.query,
          paneName
        }
      });
    },
    resetCurrentUserToken() {
      this.$api.framework.user.resetCurrentUserToken().then(res => {
        if (res.Status == 'OK') {
          this.userToken = res.Return;
          this.$Message.success(this.$t('message.executesuccess'));
        }
      });
    },
    getUserInfo() {
      let data = {};
      this.$api.framework.user.getUser(data).then(res => {
        if (res.Status == 'OK') {
          const {teamRoleList = []} = res.Return || {};
          this.teamRoleList = teamRoleList;
          this.userInfo = res.Return || {};
          this.$set(this.formValue, 'avatar', this.userInfo.avatar || '');
          this.formSetting.forEach(item => {
            if (item && item.type != 'slot') {
              this.$set(this.formValue, item.name, this.userInfo[item.name] || '');
            }
          });
        }
      });
    },
    // 只更新表单内的候选头像，保存成功前不修改全局用户信息。
    changeAvatar(avatar) {
      this.$set(this.formValue, 'avatar', avatar);
    },
    getCurrentUserToken() {
      this.$api.common.getCurrentUserToken().then(res => {
        this.userToken = res.Return;
      });
    },
    save: function() {
      let _this = this;
      let refsName = this.paneName;
      if (!this.$refs[refsName].valid()) {
        return;
      }
      let data = this.$refs[refsName].getFormValue();
      if (refsName !== 'password') {
        delete data.token;
        if (this.userInfo.roleUuidList == undefined) {
          data.roleUuidList = '';
        }
        data.roleUuidList = _this.userInfo.roleUuidList;
        const avatar = this.formValue.avatar || '';
        const hasAvatarChange = avatar && avatar !== (this.userInfo.avatar || '');
        if (hasAvatarChange) {
          // 合并原有扩展信息，避免保存头像时覆盖用户的其他设置。
          data.userInfo = JSON.stringify({ ...JSON.parse(this.userInfo.userInfo || '{}'), avatar });
        }
        this.$api.framework.user.saveCurrentUser(data).then(res => {
          if (res.Status == 'OK') {
            if (hasAvatarChange) {
              // 使用本次实际提交的头像，避免异步保存期间的新候选头像被误认为已保存。
              this.$set(this.userInfo, 'avatar', avatar);
              this.$set(this.userInfo, 'userInfo', data.userInfo);
            }
            this.$store.dispatch('getUserInfo');
            this.$Message.success(this.$t('message.savesuccess'));
          }
        });
      } 
    },
    openViewAuthorizationDialog() {
      this.isShowAuthDialog = true;
    },
    closeViewAuthorizationDialog() {
      this.isShowAuthDialog = false;
    }
  },
  computed: {
    hasAuth() {
      //任务授权权限
      return this.$store.getters.userAuthList.includes('PROCESS_BASE');
    },
    moduleList() {
      return this.$store.state.topMenu.moduleList;
    },
    canShow() {
      return this.hasAuth && !this.$utils.isEmpty(this.moduleList) && this.moduleList.some(v => v.moduleId == 'process');
    },
    userAuthList() {
      // 复制同源权限用于展示，名称缺失时回退编码，保留来源且不修改全局鉴权数据。
      const authList = this.$store.state.userInfo?.userAuthList;
      return (Array.isArray(authList) ? authList : []).filter(item => item && typeof item === 'object').map(item => ({
        ...item,
        authName: typeof item.authName === 'string' && item.authName.trim() ? item.authName : String(item.auth || '')
      }));
    }
  },
  watch: {
    // 只在首次打开时加载设置，切换分类保留待保存的时区。
    personalizationSection(section) {
      if (!this.visitedPersonalizationSections.includes(section)) {
        this.visitedPersonalizationSections.push(section);
      }
    },
    '$route.query.paneName'(paneName) {
      const targetPaneName = paneName || 'usersetting';
      if (targetPaneName !== this.paneName) {
        this.normalizePaneName(targetPaneName);
      }
    }
  }
};
</script>
<style lang="less">
@import (reference) '~@/resources/assets/css/variable.less';
.user_setting {
  position: relative;
  .user_content {
    .avatar-upload {
      position: relative;
      .avatar {
        cursor: pointer;
        position: relative;
        &:hover {
          &::before {
            content: attr(data-content);
            position: absolute;
            z-index: 2;
            display: block;
            width: 72px;
            height: 72px;
            line-height: 72px;
            text-align: center;
            border-radius: 50%;
            font-size: 13px;
            color: @white;
            background-color: rgba(0, 0, 0, 0.6);
          }
        }
      }
    }
  }
  .save {
    margin-left: 120px;
  }
  .clearCache {
    margin-left: 10px;
    margin-top: 24px;
  }
  .ivu-tag {
    font-size: @font-size-base;
  }
}
</style>
<style lang="less" scoped>
@import (reference) '../tenantconfig/settings-section-index.less';

.personalization-nav {
  .settings-section-index();
}
.personalization-link {
  display: block;
  width: 100%;
  border: 0;
  text-align: start;
  font: inherit;
  background: none;
  .settings-section-item();
}
.personalization-content {
  min-width: 0;
  padding: 8px 0 16px;
}
::v-deep .ivu-tabs-bar {
  border-bottom: 0px solid #ccc !important;
}
.tsfont-arrow-right {
  font-size: 12px;
}
</style>
