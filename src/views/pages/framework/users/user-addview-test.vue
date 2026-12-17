<template>
  <div class="user-addview">
    <TsContain ref="container" border="border">
      <template v-slot:navigation>
        <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
      </template>
      <template v-slot:topLeft>
        <span>{{ pageTitle }}</span>
        <span class="ml-md text-tip">{{ $t('term.framework.userpagestatetest') }}</span>
      </template>
      <template v-slot:topRight>
        <div class="action-group">
          <span v-if="!uuid && current === 0" class="action-item">
            <Button :disabled="!Object.keys(sampleValues).length" @click="fillSample">{{ $t('term.framework.fillpagesample') }}</Button>
          </span>
          <span class="action-item">
            <Button @click="viewPageState">{{ $t('term.framework.viewpagestate') }}</Button>
          </span>
          <span v-if="!uuid" class="action-item">
            <Button v-if="current === 0" type="primary" @click="next">{{ $t('page.thenextstep') }}</Button>
            <Button v-else @click="current = 0">{{ $t('page.previousstep') }}</Button>
          </span>
          <span v-else-if="readonly" class="action-item">
            <Button type="primary" @click="setReadonly(false)">{{ $t('page.edit') }}</Button>
          </span>
        </div>
      </template>
      <div slot="content" class="content">
        <div v-if="!uuid">
          <div class="step">
            <Steps :current="current" :status="stepStatus">
              <Step
                v-for="(step, index) in stepList"
                :key="index"
                :title="step"
                @click.native="index ? next() : current = 0"
              ></Step>
            </Steps>
          </div>
          <div v-show="current === 0" class="form">
            <TsForm ref="userForm" :itemList="formData">
              <template v-slot:vipLevel>
                <RadioGroup v-model="vipField.value">
                  <Radio :label="0" class="mr-sm">
                    <span>{{ $t('page.nothave') }}</span>
                  </Radio>
                  <Radio
                    v-for="vipLevel in 1"
                    :key="vipLevel"
                    :label="vipLevel"
                    class="mr-sm"
                  >
                    <img :src="$store.getters.getVipIconByLevel(vipLevel, true)" width="24" :alt="$t('term.framework.userlevel')" />
                  </Radio>
                </RadioGroup>
              </template>
            </TsForm>
            <Button type="primary" @click="next">{{ $t('page.thenextstep') }}</Button>
          </div>
          <div v-show="current === 1">
            <CommonAuth ref="commonAuth" :authList="authList" :authRoleSelectList="authRoleSelectList"></CommonAuth>
            <Button @click="current = 0">{{ $t('page.previousstep') }}</Button>
          </div>
        </div>
        <Tabs v-else v-model="tabsName">
          <TabPane :label="stepList[0]" name="user">
            <div class="form">
              <TsForm ref="userForm" :itemList="formData">
                <template v-slot:vipLevel>
                  <RadioGroup v-model="vipField.value">
                    <Radio :label="0" :disabled="readonly" class="mr-sm">
                      <span>{{ $t('page.nothave') }}</span>
                    </Radio>
                    <Radio
                      v-for="vipLevel in 1"
                      :key="vipLevel"
                      :label="vipLevel"
                      :disabled="readonly"
                      class="mr-sm"
                    >
                      <img :src="$store.getters.getVipIconByLevel(vipLevel, true)" width="24" :alt="$t('term.framework.userlevel')" />
                    </Radio>
                  </RadioGroup>
                </template>
                <template v-slot:teamRoleList>
                  <span v-for="team in teamRoleList" :key="team.id">
                    <Poptip trigger="hover" placement="right-start">
                      <Tag class="ivu-tag">{{ team.name }}</Tag>
                      <div slot="content">
                        <div v-for="(item, index) in team.teamList" :key="index">
                          <p v-if="item.name && item.childrenTeamName">{{ item.name }} <span class="tsfont-arrow-right"></span> {{ item.childrenTeamName }}</p>
                          <p v-else>{{ item.name || item.childrenTeamName }}</p>
                        </div>
                      </div>
                    </Poptip>
                  </span>
                </template>
              </TsForm>
            </div>
          </TabPane>
          <TabPane :label="stepList[1]" name="auth">
            <CommonAuth
              ref="commonAuth"
              :authList="authList"
              :authUserSelectList="authUserSelectList"
              :authRoleSelectList="authRoleSelectList"
              :authRoleAuthSourcePathList="authRoleAuthSourcePathList"
              :readOnly="readonly"
            ></CommonAuth>
          </TabPane>
        </Tabs>
      </div>
    </TsContain>
    <TsDialog
      v-if="snapshot"
      :isShow="true"
      :title="$t('term.framework.viewpagestate')"
      :pageState="{ignore: true}"
      width="large"
      :hasFooter="false"
      @on-close="snapshot = null"
    >
      <JsonViewer
        boxed
        copyable
        :expand-depth="snapshot.currentTab === 'auth' || current === 1 ? 4 : 8"
        :value="snapshot"
      ></JsonViewer>
    </TsDialog>
  </div>
</template>

<script>
import CommonAuth from './common/common-auth.vue';
import UserAddviewTestStateMixin from './user-addview-test-state-mixin.js';

export default {
  name: 'UserAddviewTest',
  components: {
    TsForm: () => import('@/resources/plugins/TsForm/TsForm.vue'),
    JsonViewer: () => import('vue-json-viewer'),
    CommonAuth
  },
  mixins: [UserAddviewTestStateMixin],
  data() {
    return {
      formData: [
        {
          type: 'text',
          name: 'uuid',
          value: null,
          isHidden: true,
          disabled: true,
          label: 'uuid',
          validateList: ['required']
        },
        {
          type: 'text',
          name: 'userId',
          pageState: {includeValue: true, writable: true},
          disabled: false,
          value: '',
          placeholder: '',
          maxlength: 50,
          width: '100%',
          label: 'ID',
          validateList: [{ name: 'required', message: this.$t('form.placeholder.pleaseinput', {target: 'Id'}) }, { name: 'name-special' }, {
            name: 'searchUrl',
            url: '/api/rest/user/save',
            key: 'userId'
          }],
          errorMessage: ''
        },
        {
          type: 'text',
          name: 'userName',
          pageState: {includeValue: true, writable: true},
          disabled: false,
          value: '',
          placeholder: '',
          maxlength: 50,
          width: '100%',
          label: this.$t('page.username'),
          validateList: [{ name: 'required', message: this.$t('form.placeholder.pleaseinput', {target: this.$t('page.username')}) }, { name: 'name-special' }]
        },
        {
          type: 'slot',
          name: 'vipLevel',
          pageState: {includeValue: true, writable: true, allowedValues: [0, 1], description: `0 = ${this.$t('page.nothave')}, 1 = VIP`},
          value: 0,
          width: '100%',
          label: this.$t('term.framework.userlevel')
        },
        {
          type: 'password',
          name: 'password',
          pageState: {sensitive: true},
          disabled: false,
          value: '',
          placeholder: '',
          label: this.$t('term.framework.setpwd'),
          clearable: false,
          width: '100%',
          showPassword: true,
          validateList: [
            { name: 'required', message: this.$t('form.placeholder.pleaseinput', {target: this.$t('page.password')}) },
            {
              name: 'passcode',
              message: this.$t('message.passcode')
            }
          ]
        },
        {
          type: 'password',
          name: 'confirmpwd',
          pageState: {sensitive: true},
          disabled: false,
          value: '',
          placeholder: '',
          clearable: false,
          label: this.$t('term.framework.confirmpwd'),
          width: '100%',
          showPassword: true,
          validateList: [
            { name: 'required', message: this.$t('term.framework.pleaseconfirmpwd') },
            {
              name: 'passcode',
              message: this.$t('message.passcode')
            }
          ]
        },
        {
          type: 'email',
          name: 'email',
          pageState: {includeValue: true, writable: true},
          disabled: false,
          value: '',
          placeholder: '',
          maxlength: 50,
          width: '100%',
          label: this.$t('page.email'),
          validateList: [{ name: 'mail', message: this.$t('message.pleaseentertruetarget', {target: this.$t('page.email')}) }]
        },
        {
          type: 'tel',
          name: 'phone',
          pageState: {includeValue: true, writable: true},
          disabled: false,
          value: '',
          placeholder: '',
          maxlength: 11,
          width: '100%',
          label: this.$t('page.phonenumber'),
          validateList: [
            { name: 'number', message: this.$t('term.framework.inputphonenumber') },
            { name: 'phone', message: this.$t('message.pleaseentertruetarget', {target: this.$t('page.phonenumber')}) }
          ]
        },
        {
          type: 'switch',
          name: 'isActive',
          pageState: {includeValue: true, writable: true},
          disabled: false,
          value: 1,
          trueValue: 1,
          falseValue: 0,
          label: this.$t('page.isactive')
        },
        {
          type: 'userselect',
          name: 'teamUuidList',
          pageState: {includeValue: true, writable: true},
          label: this.$t('page.userteam'),
          placeholder: this.$t('form.placeholder.pleaseinput', {target: this.$t('term.framework.searchcontent')}),
          search: true,
          multiple: true,
          width: '100%',
          transfer: true,
          groupList: ['team']
        },
        {
          type: 'userselect',
          name: 'roleUuidList',
          pageState: {includeValue: true, writable: true},
          label: this.$t('page.role'),
          search: true,
          multiple: true,
          width: '100%',
          transfer: true,
          groupList: ['role'],
          onChange: this.roleChange
        },
        {
          type: 'slot',
          isHidden: true,
          label: this.$t('term.framework.grouprole'),
          name: 'teamRoleList'
        }
      ],
      uuid: this.$route.query.uuid,
      current: 0,
      tabsName: this.$route.query.key === 'auth' ? 'auth' : 'user',
      stepList: [this.$t('page.basicinfo'), this.$t('page.auth')],
      stepStatus: 'process',
      readonly: false,
      teamRoleList: [],
      authList: [],
      authUserSelectList: {},
      authRoleSelectList: {},
      authRoleAuthSourcePathList: [],
      snapshot: null
    };
  },
  created() {
    if (this.uuid) {
      const {readonly, userId} = this.$route.query;
      this.setReadonly(['true', '1'].includes(readonly));
      this.loadUser(userId);
    }
    this.loadAuthList();
  },
  methods: {
    // 示例与控制台共用同一个接口，不直接修改表单数据。
    async fillSample() {
      const result = await this.$pageState.fillForm('userForm', this.sampleValues);
      if (!result.ok) this.$Message.error(this.$t('message.executefailed'));
    },
    // 先采集再打开弹窗，不监听表单内容或持续刷新 JSON。
    async viewPageState() {
      this.snapshot = await this.$pageState.getState();
    },
    // 仅做新增向导的本地校验，授权步骤没有提交入口。
    next() {
      if (this.current === 1) {
        return;
      }
      const form = this.$refs.userForm;
      if (!form.valid()) {
        this.stepStatus = 'error';
        return;
      }
      const {password, confirmpwd} = form.getFormValue();
      if (password !== confirmpwd) {
        this.$Message.error(this.$t('term.framework.pwdnotsame'));
        this.stepStatus = 'error';
        return;
      }
      this.stepStatus = 'process';
      this.current = 1;
    },
    // 和正式页一致，编辑时账号保持禁用，只读时显示分组角色。
    setReadonly(readonly) {
      this.readonly = readonly;
      this.formData.forEach(item => {
        this.$set(item, 'disabled', readonly || item.name === 'userId' || item.name === 'uuid');
        if (item.type === 'userselect') {
          this.$set(item, 'readonly', readonly);
        }
        if (item.name === 'teamRoleList') {
          item.isHidden = !readonly;
        }
      });
    },
    // 仅回填表单声明的非密码字段，编辑时密码留空且非必填。
    async loadUser(userId) {
      this.formData.forEach(item => {
        if (item.type === 'password') {
          item.validateList = [{name: 'passcode', message: this.$t('message.passcode')}];
        } else if (item.name === 'userId') {
          item.value = userId || '';
        }
      });
      const res = await this.$api.framework.user.getUserForEdit({userUuid: this.uuid});
      if (res.Status === 'OK') {
        const user = res.Return;
        this.formData.forEach(item => {
          if (item.type !== 'password' && Object.prototype.hasOwnProperty.call(user, item.name)) {
            this.$set(item, 'value', user[item.name]);
          }
        });
        this.teamRoleList = user.teamRoleList || [];
      }
    },
    // 初始数据读取沿用正式页的权限目录、直接授权与继承授权。
    async loadAuthList() {
      const res = await this.$api.common.getAuthGrouplist({});
      if (res.Status === 'OK') {
        this.authList = res.Return.authGroupList;
      }
      if (this.uuid) {
        const auth = await this.$api.common.getUserAuth({userUuid: this.uuid});
        if (auth.Status === 'OK') {
          this.authUserSelectList = auth.Return.userAuthObj || {};
          this.authRoleSelectList = auth.Return.userRoleAuthObj || {};
          this.authRoleAuthSourcePathList = auth.Return.userRoleAuthSourcePathList || [];
        }
      }
    },
    // 临时角色变动只重新查询继承权限，不提交授权。
    async roleChange(values) {
      this.authRoleAuthSourcePathList = [];
      const roleUuidList = values.map(item => item.substring(item.lastIndexOf('#') + 1));
      const res = await this.$api.common.getRoleAuth({roleUuidList});
      if (res.Status === 'OK') {
        this.authRoleSelectList = res.Return.roleAuthList || {};
      }
    }
  },
  computed: {
    // 只补齐空白文本，保留用户已输入的数据和已有选择。
    sampleValues() {
      const sample = {userId: 'demo123', userName: 'Demo', email: 'demo@example.com', phone: '13800000000'};
      this.formData.forEach(item => {
        if (item.value) delete sample[item.name];
      });
      return sample;
    },
    // 标题只反映操作模式，避免把账号拼入页面状态。
    pageTitle() {
      if (this.readonly) {
        return this.$t('term.framework.viewuser');
      }
      return this.$t(this.uuid ? 'dialog.title.edittarget' : 'dialog.title.createtarget', {target: this.$t('page.user')});
    },
    // 等级插槽与表单使用同一字段，避免依赖配置项的排列顺序。
    vipField() {
      return this.formData.find(item => item.name === 'vipLevel');
    }
  }
};
</script>

<style lang="less" scoped>
.user-addview {
  .step {
    width: 50%;
    margin: 0 auto;
    padding: 40px 0;
  }
  .form {
    width: 40%;
    margin: 0 auto;
    button {
      margin-left: 120px;
    }
  }
}
</style>
