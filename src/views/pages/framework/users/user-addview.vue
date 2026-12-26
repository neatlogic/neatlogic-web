<template>
  <div class="user-addview">
    <TsContain border="border" topLeftWidth="1fr" topRightWidth="max-content">
      <template v-slot:navigation>
        <template v-if="canBack">
          <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
        </template>
        <template v-else>
          <span>{{ prevsetting.name }}</span>
        </template>
      </template>
      <template v-slot:topLeft>
        <span>{{ uuid && readonly?$t('term.framework.viewuser'):(uuid && !readonly?$t('dialog.title.edittarget', {target: $t('page.user')}):$t('dialog.title.createtarget', {target: $t('page.user')})) }}</span>
        <template v-if="uuid && userDetail">
          <Divider type="vertical" />
          <span class="user-edit-target">
            {{ userDetail.userName || userDetail.userId }}
            <span v-if="userDetail.userId && userDetail.userId !== userDetail.userName" class="text-grey">({{ userDetail.userId }})</span>
          </span>
        </template>
      </template>
      <div slot="topRight" class="action-group">
        <div v-if="uuid ? tabsName === 'auth' : current === 1" class="action-item">
          <div class="flex-start">
            <span class="mr-sm">{{ $t('page.module') }}</span>
            <TsFormSelect
              v-model="authModule"
              name="authModule"
              :pageState="{ description: $t('page.module'), writable: false }"
              :dataList="authList"
              valueName="name"
              textName="displayName"
              :placeholder="$t('page.all')"
              :width="200"
              search
              clearable
              transfer
              @on-change="resetAuthScroll"
            />
          </div>
        </div>
        <div v-if="$utils.isEmpty(uuid)" class="action-item">
          <Button
            v-show="current > 0"
            class="mr-sm"
            type="default"
            @click="current -= 1"
          >{{ $t('page.previousstep') }}</Button>
          <Button v-show="current != 1" type="primary" @click="next()">{{ $t('page.thenextstep') }}</Button>
          <Button
            v-show="current == 1"
            type="primary"
            :loading="isLoading"
            @click="submit()"
          >{{ $t('dialog.title.createtarget', {target: $t('page.user')}) }}</Button>
        </div>
        <div v-else class="action-item">
          <Button v-if="readonly" type="primary" @click="readonly = false">{{ $t('page.edit') }}</Button>
          <Button
            v-else
            type="primary"
            :loading="isLoading"
            @click="editSave()"
          >{{ $t('page.save') }}</Button>
        </div>
      </div>
      <div slot="content" class="content">
        <div v-if="$utils.isEmpty(uuid)">
          <div class="step">
            <Steps :current="current" :status="stepStatus">
              <Step
                v-for="(litem, lindex) in stepList"
                :key="lindex"
                :title="litem"
                @click.native="stepClick(lindex)"
              ></Step>
            </Steps>
          </div>
          <div v-show="current == 0" class="form">
            <TsForm ref="userForm" :itemList="formData">
              <template slot="vipLevel">
                <RadioGroup v-model="formData[3].value">
                  <Radio :label="0" class="vip-level-item">
                    <span>{{ $t('page.nothave') }}</span>
                  </Radio>
                  <Radio
                    v-for="vipLevel in 1"
                    :key="vipLevel"
                    :label="vipLevel"
                    class="vip-level-item"
                  >
                    <img :src="getVipIconByLevel(vipLevel)" class="vip-icon" />
                  </Radio>
                </RadioGroup>
              </template>
            </TsForm>
            <Button v-show="current != 1" type="primary" @click="next()">{{ $t('page.thenextstep') }}</Button>
          </div>
          <div v-show="current == 1" class="auth btn">
            <CommonAuth
              ref="commonAuth"
              :authList="authList"
              :authModule="authModule"
              :authRoleSelectList="authRoleSelectList"
            ></CommonAuth>
            <Button v-show="current > 0" type="default" @click="current -= 1">{{ $t('page.previousstep') }}</Button>
            <Button v-show="current != 1" type="primary" @click="next()">{{ $t('page.thenextstep') }}</Button>
            <Button
              v-show="current == 1"
              type="primary"
              :loading="isLoading"
              @click="submit()"
            >{{ $t('dialog.title.createtarget', { target: $t('page.user') }) }}</Button>
          </div>
        </div>
        <div v-else style="heigth: 100%">
          <Tabs v-model="tabsName">
            <TabPane :label="basicInfoTabLabelName" name="user">
              <div class="form">
                <TsForm v-if="formShow" ref="userForm" :itemList="formData">
                  <template slot="vipLevel">
                    <RadioGroup v-model="formData[3].value" class="vip-level-item">
                      <Radio :label="0" class="vip-level-item" :disabled="readonly ? true : false">
                        <span>{{ $t('page.nothave') }}</span>
                      </Radio>
                      <Radio
                        v-for="vipLevel in 1"
                        :key="vipLevel"
                        :label="vipLevel"
                        class="vip-level-item"
                        :disabled="readonly ? true : false"
                      >
                        <img :src="getVipIconByLevel(vipLevel)" class="vip-icon" />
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
                  <template v-if="uuid" v-slot:token>
                    <div>
                      <span class="mr-md">{{ userToken }}</span>
                      <span><Button
                        v-show="!readonly"
                        class="reCreate"
                        size="small"
                        type="default"
                        @click="resetUserToken(uuid)"
                      >{{ $t('page.recreate') }}</Button></span>
                    </div>
                  </template>
                </TsForm>
              </div>
            </TabPane>
            <TabPane :label="authTabLabelName" name="auth">
              <div v-if="authUserSelectList !== '{}'" class="auth">
                <CommonAuth
                  v-if="!isRefreshCommonAuth"
                  ref="commonAuth"
                  :authList="authList"
                  :authModule="authModule"
                  :authUserSelectList="authUserSelectList"
                  :authRoleSelectList="authRoleSelectList"
                  :authRoleAuthSourcePathList="authRoleAuthSourcePathList"
                  :readOnly="readonly"
                ></CommonAuth>
              </div>
            </TabPane>
          </Tabs>
        </div>
      </div>
    </TsContain>
    <TsDialog
      :isShow.sync="tabsaveModel"
      width="437"
      :title="$t('page.tip')"
      :cancelText="$t('page.cancel')"
      :content="$t('term.framework.saveuserchange')"
      :okText="$t('page.confirm')"
      @on-ok="tabsJumping('ok')"
      @on-cancel="tabsJumping('cancel')"
    > </TsDialog>
    <TsDialog
      :isShow.sync="submitModel"
      className="vertical-center-modal"
      width="437"
      :showCloseIcon="false"
      :hasHeader="false"
      :hasFooter="false"
    >
      <div class="submitModelBox">
        <div class="submit-model-title">
          <i class="tsfont-check-s text-success"></i>{{ $t('term.deploy.createsuccess') }}
        </div>
        <div class="submit-btn-list">
          <Button size="large" type="primary" @click="backUserManage(); saveProfile('backuserlist')">{{ $t('term.framework.backtouserlist') }}</Button>
        </div>
        <div class="submit-btn-list">
          <Button size="large" @click="continueCreate(); saveProfile('keeponcreate')">{{ $t('term.framework.continuecreate') }}</Button>
        </div>
        <div class="submit-btn-list">
          <Button size="large" @click="editCrrentUser(); saveProfile('edituser')">{{ $t('dialog.title.edittarget', {target: $t('page.user')}) }}</Button>
        </div>
        <div class="submit-btn-list">
          <Checkbox v-model="submitMessage">{{ $t('term.framework.notips') }} <i class="tsfont-question-o" :title="$t('term.framework.editinsetting')"></i></Checkbox>
        </div>
      </div>
    </TsDialog>
  </div>
</template>
<script>
import CommonAuth from './common/common-auth.vue';
export default {
  name: 'UserAddview',
  components: {
    TsForm: () => import('@/resources/plugins/TsForm/TsForm.vue'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect.vue'),
    CommonAuth
  },
  props: [''],
  data() {
    return {
      formData: [
        {
          type: 'text',
          name: 'uuid',
          value: this.uuid || null,
          isHidden: true,
          disabled: true,
          label: 'uuid',
          validateList: ['required']
        },
        {
          type: 'text',
          name: 'userId',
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
          value: 0,
          width: '100%',
          label: this.$t('term.framework.userlevel')
        },
        {
          type: 'password',
          name: 'password',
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
          ],
          onChange: this.psdChange
        },
        {
          type: 'password',
          name: 'confirmpwd',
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
          ],
          onChange: this.psdChange
        },
        {
          type: 'email',
          name: 'email',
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
          disabled: false,
          value: 1,
          trueValue: 1,
          falseValue: 0,
          label: this.$t('page.isactive')
        },
        {
          type: 'userselect',
          name: 'teamUuidList',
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
        },
        {
          type: 'slot',
          isHidden: true,
          label: this.$t('term.framework.token'),
          name: 'token'
        }
      ],
      teamRoleList: [],
      uuid: '', //用户uuid
      userId: '', //用户id
      newUserUuid: '', //新建uuid
      current: 0, //步骤
      stepStatus: 'process', //步骤状态
      userKey: false, //判断是否有相同用户
      authList: [], //权限列表
      authModule: null, //仅用于筛选授权面板，不参与保存和变更判断
      userDetail: null, //用户详情
      tabsName: null, //tabs标签
      authRoleSelectList: {}, //角色授权选中回显列表
      authRoleAuthSourcePathList: [], //已保存的角色来源路径，仅用于只读权限提示。
      authUserSelectList: {}, //用户授权选中回显列表
      formShow: false,
      path: '', //跳转路径
      userData: null, //用户所有初始化数据
      userToken: '', //用户令牌
      defaultUserDataTab: null, //用户基本信息数据
      userTabsAuthList: null, //用户授权信息数据
      submitModel: false, //提交成功模态框
      basicInfoTabLabelName: '',
      authTabLabelName: '',
      leaveName: '', //准备进入tabsname
      tabSaveTip: true,
      tabsaveModel: false,
      readonly: false, //只读模式
      stepList: [this.$t('page.basicinfo'), this.$t('page.auth')],
      submitMessage: false, //不再提示
      convenienceDetail: null, //个性化设置
      prevsetting: {
        router: '/user-manage',
        name: this.$t('term.framework.userlist')
      },
      canBack: false,
      isLoading: false,
      defaultAuthUserSelectList: {}, // 默认授权列表回显选中数据
      isRefreshCommonAuth: false // 是否刷新授权列表
    };
  },
  beforeCreate() {},
  created() {
    if (sessionStorage.getItem('useraddPrev')) {
      let prevsetting = JSON.parse(sessionStorage.getItem('useraddPrev'));
      if (prevsetting.router != '/') {
        this.prevPath = prevsetting;
      }
    }
    this.initData();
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
    initData() {
      let { uuid = null, userId = null, key = null, readonly = false } = this.$route.query;
      this.uuid = uuid;
      this.userId = userId;
      this.tabsName = key;
      this.readonly = readonly;
      this.handleDataByUuid();
      this.handleReadonly();
      this.basicInfoTabLabelName = this.getLabel(this.$t('page.basicinfo'), 'user');
      this.authTabLabelName = this.getLabel(this.$t('page.auth'), 'auth');
      this.getAuthList();
      this.getProfile();
    },
    handleDataByUuid() {
      if (!this.$utils.isEmpty(this.uuid)) {
        this.getUserDetail(this.uuid);
        this.getAuthSelect(this.uuid);
        this.getUserToken(this.uuid);
      }
    },
    handleReadonly() {
      if (this.readonly) {
        this.formData.forEach(item => {
          item.disabled = true;
        });
        this.formData
          .filter(d => d.name == 'roleUuidList' || d.name == 'teamUuidList')
          .forEach(item => {
            item.readonly = true;
          });
      } else {
        this.formData.forEach(item => {
          if (this.uuid && item.name == 'userId') {
            item.disabled = true;
          } else if (item.name != 'uuid') {
            item.disabled = false;
            item.readonly = false;
          }
        });
      }
      if (this.readonly && this.uuid) {
        let findTeamRoleItem = this.formData.find(v => v.name === 'teamRoleList');
        if (findTeamRoleItem) {
          findTeamRoleItem.isHidden = false;
        }
      }
    },
    //密码框改变
    psdChange: function(val) {
      if (this.userId != null) {
        let psd = this.formData.find(d => d.name === 'password');
        let newpwd = this.formData.find(d => d.name === 'confirmpwd');
        if (val != '') {
          psd.validateList = [
            {
              name: 'passcode',
              message: this.$t('message.passcode')
            }
          ];
          newpwd.validateList = [
            {
              name: 'passcode',
              message: this.$t('message.passcode')
            }
          ];
        } else if (val == '') {
          if (psd) {
            delete psd.validateList;
          }
          if (newpwd) {
            delete newpwd.validateList;
          }
        }
      }
    },
    //步骤条点击
    stepClick(index) {
      if (index == '1') {
        this.next();
      } else {
        this.current = index;
      }
    },
    //编辑当前用户
    editCrrentUser() {
      let val = '';
      if (this.newUserUuid != null) {
        val = this.newUserUuid;
      }
      this.$router.push({
        path: 'user-addview',
        query: { uuid: val }
      });
    },
    //继续创建
    continueCreate() {
      this.$router.replace({
        path: 'user-addview',
        query: { userId: '', key: Date.now(), uuid: '' }
      });
    },
    //下一步
    next() {
      let data = this.$refs.userForm.getFormValue();
      if (!this.$refs.userForm.valid()) {
        this.stepStatus = 'error';
        return;
      }
      this.userKey = true;
      if (data.password !== data.confirmpwd) {
        this.$Message.error(this.$t('term.framework.pwdnotsame'));
        this.stepStatus = 'error';
        return;
      }
      if (this.userId != undefined) {
        this.userKey = true;
      }
      if (this.userKey) {
        this.stepStatus = 'process';
        this.current += 1;
      }
    },
    //新增保存
    async submit() {
      this.isLoading = true;
      let userData = this.$refs.userForm.getFormValue();
      userData.password = '{MD5}' + this.$md5(userData.password);
      delete userData.confirmpwd;
      delete userData.token;
      let authList = this.$refs.commonAuth.authSelectList;
      userData.userAuthList = authList;
      await this.$api.framework.user
        .saveUser(userData)
        .then(res => {
          if (res.Status == 'OK') {
            this.newUserUuid = res.Return;
            this.formData.forEach(item => {
              if (item.name == 'uuid') {
                item.value = this.newUserUuid;
              }
            });
            this.userData = this.getData();
            if (this.convenienceDetail && this.convenienceDetail.checked == '1') {
              this.submitModel = true;
            } else {
              this.$Message.success(this.$t('message.executesuccess'));
              let data = this.convenienceDetail.userProfileOperateList.find(d => d.checked == '1');
              if (data) {
                let value = data.value;
                switch (value) {
                  //返回用户列表
                  case 'backuserlist':
                    this.backUserManage();
                    break;
                  //编辑用户
                  case 'edituser':
                    this.editCrrentUser();
                    break;
                  //继续创建
                  case 'keeponcreate':
                    this.continueCreate();
                    break;
                }
              }
            }
          }
        })
        .finally(() => { this.isLoading = false; });
    },
    //编辑保存
    editSave() {
      if (this.tabsName == 'user') {
        let data = this.$refs.userForm.getFormValue();
        if (!this.$refs.userForm.valid()) {
          return false;
        }
        if (data.password !== data.confirmpwd) {
          this.$Message.error(this.$t('term.framework.pwdnotsame'));
          this.stepStatus = 'error';
          return false;
        }
        if (data.password != null) {
          data.password = '{MD5}' + this.$md5(data.password);
        }
        delete data.confirmpwd;
        delete data.token;
        this.isLoading = true;
        this.$api.framework.user
          .saveUser(data)
          .then(res => {
            if (res.Status == 'OK') {
              this.$Message.success(this.$t('message.savesuccess'));
              this.defaultUserDataTab = this.$refs.userForm ? this.$refs.userForm.getFormValue() : null;
              this.userData = this.getData();
              //基本信息保存后重新读取分组和角色的真实继承路径。
              return this.getAuthSelect(this.uuid).then(() => this.$nextTick()).then(() => {
                //刷新后同步已保存快照，避免新角色覆盖直接授权时误报授权未保存。
                this.userTabsAuthList = this.$refs.commonAuth ? this.$utils.deepClone(this.$refs.commonAuth.authSelectList) : null;
                this.userData = this.getData();
              });
            }
          })
          .finally(() => { this.isLoading = false; });
      } else if (this.tabsName == 'auth') {
        let authList = this.$refs.commonAuth.authSelectList;
        let data = {
          action: 'cover',
          userAuthList: authList,
          userUuidList: [this.uuid]
        };
        this.isLoading = true;
        this.$api.common
          .saveAuth(data)
          .then(res => {
            if (res.Status == 'OK') {
              this.$Message.success(this.$t('message.executesuccess'));
              //保存后从服务端刷新包含权限，未保存的勾选不在本地展开。
              return this.getAuthSelect(this.uuid).then(() => this.$nextTick()).then(() => {
                //等待直接授权和只读集合回显完成，再同步已保存快照，避免误报未保存。
                this.userTabsAuthList = this.$refs.commonAuth ? this.$utils.deepClone(this.$refs.commonAuth.authSelectList) : null;
                this.userData = this.getData();
              });
            }
          })
          .finally(() => { this.isLoading = false; });
      }
    },
    //获取当前用户信息
    getUserDetail(id) {
      let obj_name = this.formData.find(d => d.name === 'userId');
      let psd = this.formData.find(d => d.name === 'password');
      let newpwd = this.formData.find(d => d.name === 'confirmpwd');
      if (newpwd) {
        delete newpwd.validateList;
      }
      if (psd) {
        delete psd.validateList;
      }
      if (obj_name) {
        obj_name.disabled = true;
      }
      this.formShow = true;
      let data = {
        userUuid: id
      };
      this.$api.framework.user.getUserForEdit(data).then(res => {
        if (res.Status == 'OK') {
          let row = res.Return;
          this.userDetail = row;
          for (let r in row) {
            this.formData.forEach(item => {
              if (item.name == r) {
                item.value = row[r];
              }
            });
          }
          this.teamRoleList = row.teamRoleList;
          let obj = this.formData.find(d => d.name === 'teamUuidList');
          if (obj) {
            obj.value = row.teamUuidList;
          }
        }
      });
    },
    //获取用户授权列表
    getAuthSelect: function(val) {
      let uuid = val;
      let data = {
        userUuid: uuid
      };
      //返回请求，保证基本信息保存的加载状态覆盖来源刷新过程。
      return this.$api.common.getUserAuth(data).then(res => {
        if (res.Status == 'OK') {
          let userAuthList = this.$utils.deepClone(res.Return.userAuthObj);
          this.authUserSelectList = userAuthList;
          this.defaultAuthUserSelectList = userAuthList; // 修复切换到基本信息，选择不保存，再次切换到授权tab时，没有恢复为原始数据
          let userRoleAuthList = this.$utils.deepClone(res.Return.userRoleAuthObj);
          this.authRoleSelectList = userRoleAuthList;
          //旧接口未返回来源时回退统一提示，避免保留上一次用户的数据。
          this.authRoleAuthSourcePathList = res.Return.userRoleAuthSourcePathList || [];
        }
      });
    },
    //切换模块后从分组标题开始浏览，避免沿用长列表的滚动位置。
    resetAuthScroll() {
      if (this.$refs.commonAuth) {
        this.$refs.commonAuth.$el.scrollTop = 0;
      }
    },
    //获取所有权限列表
    getAuthList: function() {
      let data = {};
      this.$api.common.getAuthGrouplist(data).then(res => {
        if (res.Status == 'OK') {
          this.authList = res.Return.authGroupList;
          this.$nextTick(() => {
            setTimeout(() => {
              this.userData = this.getData();
              this.defaultUserDataTab = this.$refs.userForm?.getFormValue();
              this.userTabsAuthList = JSON.parse(JSON.stringify(this.$refs.commonAuth.authSelectList));
            }, 500);
          });
        }
      });
    },
    //初始化角色所有数据
    getData() {
      let userData = this.$refs.userForm ? this.$refs.userForm.getFormValue() : {};
      let authList = this.$refs.commonAuth ? this.$refs.commonAuth.authSelectList : [];
      userData.userAuthList = authList;
      this.canBack = true;
      return this.$utils.deepClone(userData);
    },
    //tabs点击
    tabClick(name) {
      this.isRefreshCommonAuth = false;
      this.authUserSelectList = this.defaultAuthUserSelectList; // 修复切换到基本信息，选择不保存，再次切换到授权tab时，没有恢复为原始数据
      this.leaveName = name;
      if (this.tabsName == 'user' && !this.$refs.userForm.valid()) {
        this.tabSaveTip = true; //form校验不通过无法跳转
      } else {
        if (this.tabsName != name) {
          if (name == 'auth') {
            let newData = this.$refs.userForm.getFormValue();
            if (this.$utils.isSame(newData, this.defaultUserDataTab)) {
              this.tabSaveTip = false; //可以跳转
            } else {
              this.tabSaveTip = true;
              this.tabsaveModel = true; //打开模态框
            }
          }
          if (name == 'user') {
            let newData = this.$refs.commonAuth.authSelectList;
            if (this.$utils.isSame(newData, this.userTabsAuthList)) {
              this.tabSaveTip = false; //可以跳转
            } else {
              this.tabSaveTip = true;
              this.tabsaveModel = true; //打开模态框
            }
          }
        }
      }
      return this.tabSaveTip;
    },
    //tabs model跳转确认
    tabsJumping(val) {
      if (val == 'ok') {
        //调用接口
        this.editSave();
        this.tabsaveModel = false;
        this.tabsName = this.leaveName;
        this.userData = this.getData();
      } else if (val == 'cancel') {
        this.tabsaveModel = false;
        this.tabsName = this.leaveName;
        this.isRefreshCommonAuth = true; // 修复切换到基本信息，选择不保存，再次切换到授权tab时，没有恢复为原始数据
      }
    },
    //自定义初始化tabs
    getLabel(label, name) {
      return h => {
        return h(
          'div',
          {
            style: {
              padding: '8px 16px'
            },
            on: {
              click: e => {
                const tip = this.tabClick(name); // 判断条件是否满足
                if (tip) {
                  e.stopPropagation(); // 不满足条件则阻止事件冒泡 本质是不让触发tab的on-click事件
                }
              }
            }
          },
          label
        );
      };
    },
    //角色下拉框修改
    roleChange(val) {
      //未保存的角色选择不能复用已保存角色的来源路径。
      this.authRoleAuthSourcePathList = [];
      const list = val.map(item => {
        var index = item.lastIndexOf('#');
        return item.substring(index + 1, item.length);
      });
      let data = {
        roleUuidList: list
      };
      this.$api.common.getRoleAuth(data).then(res => {
        if (res.Status == 'OK') {
          this.authRoleSelectList = res.Return.roleAuthList;
        }
      });
    },
    //获取个性化设置
    getProfile: function() {
      let data = {};
      this.$api.framework.user
        .getProfile(data)
        .then(res => {
          if (res.Status == 'OK') {
            let data = res.Return;
            data.forEach(item => {
              if (item.config) {
                item.config = JSON.parse(item.config);
              }
            });

            let list = data.find(d => d.moduleId == 'framework');
            if (list) {
              let obj = list.config.find(d => d.value == 'usercreatesuccess');
              if (obj) {
                this.convenienceDetail = obj;
              }
            }
          }
        });
    },
    //保存个性化设置
    saveProfile: function(val) {
      if (!this.submitMessage) {
        return;
      } else {
        let data = {
          moduleId: 'framework',
          checked: 0,
          name: 'usercreatesuccess',
          operate: val
        };
        this.$api.framework.user.saveProfile(data).then(res => {
          if (res.Status == 'OK') {
            // this.$Message.success('操作成功！');
          }
        });
      }
    },
    getVipIconByLevel(vipLevel) {
      return this.$store.getters.getVipIconByLevel(vipLevel, true);
    },
    getUserToken(uuid) {
      let data = {
        userUuid: uuid
      };
      this.$api.common.getUserToken(data).then(res => {
        if (res.Status == 'OK') {
          this.userToken = res.Return;
        }
        let token = this.formData.find(d => d.name === 'token');
        if (token) {
          token.isHidden = false;
        }
      });
    },
    resetUserToken(uuid) {
      let data = {
        userUuid: uuid
      };
      this.$api.framework.user.resetUserToken(data).then(res => {
        if (res.Status == 'OK') {
          this.userToken = res.Return;
          this.$Message.success(this.$t('message.executesuccess'));
        }
      });
    },
    backUserManage() {
      this.$router.push({
        path: '/user-manage'
      });
    }
  },
  filter: {},
  computed: {},
  watch: {
  },
  //路由离开之前
  beforeRouteLeave(to, from, next, url) {
    let _this = this;
    sessionStorage.removeItem('useraddPrev');
    let newData = this.getData();
    let data = this.userData;
    to ? this.path = to.fullPath : this.path = '';
    let isSame = _this.$utils.isSame(newData, data);
    if (isSame) {
      url ? this.$utils.gotoHref(url) : next();
    } else {
      let _this = this;
      this.$utils.jumpDialog.call(this, {
        save: {
          fn: async(vnode) => {
            if (this.uuid) {
              return await _this.editSave();
            } else if (this.current == 1) {
              return await _this.submit();
            } else {
              return false;
            }
          }
        }
      }, to, from, next, url);
    }
  },
  beforeRouteEnter(to, from, next) {
    if (from.fullPath && from.fullPath != '/') {
      let prevsetting = {
        router: from.fullPath,
        name: from.meta.title
      };
      sessionStorage.setItem('useraddPrev', JSON.stringify(prevsetting));
    }
    next();
  }
};
</script>
<style lang="less" scoped>
@import '~@/resources/assets/css/framework/manage.less';
.tsfont-arrow-right {
  font-size: 12px;
}
.user-addview {
  ::v-deep .content {
    height: 100%;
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
      .reCreate {
        margin-left: 0px;
      }
    }
    .btn {
      button {
        margin-right: @space-xs;
      }
    }
  }
  ::v-deep .ivu-tabs-nav .ivu-tabs-tab {
    padding: 0px;
  }
  ::v-deep .ivu-tabs-bar {
    border: none;
  }
  ::v-deep .ivu-tabs {
    height: 100%;
  }
}

.vertical-center-modal {
  display: flex;
  align-items: center;
  justify-content: center;
  .ivu-modal {
    top: 12px;
  }
}
.temporaryModelBox {
  position: relative;
  width: 100%;
  padding: 32px 0 0 64px;
  text-align: left;
  h5 {
    font-size: 16px;
  }
  p {
    line-height: 22px;
  }
}
.submitModelBox {
  text-align: center;
  button {
    width: 200px;
  }
  .submit-model-title {
    font-size: @line-height-menu;
    margin-bottom: 32px;
    i {
      font-size: 30px;
      margin-right: 10px;
    }
  }
  .submit-btn-list {
    margin-bottom: 10px;
  }
}
</style>

<style lang="less" scoped>
.user-addview {
  .vip-level-item {
    margin-right: 10px;
  }
  .vip-icon {
    width: 24px;
    vertical-align: middle;
    transform: translateY(-1px);
  }
}
</style>
