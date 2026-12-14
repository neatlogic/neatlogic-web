<template>
  <SyncTasks
    v-if="step === 'tasks' && taskId"
    :templateId="templateId"
    :taskId="taskId"
    :retrying="loading"
    @retry="retry"
    @close="close"
  ></SyncTasks>
  <TsDialog
    v-else
    :key="step === 'save' ? 'prompt' : 'wizard'"
    v-bind="dialogConfig"
    :showCloseIcon="!loading"
    @on-close="close"
  >
    <template v-slot:header>
      <Col v-if="step !== 'tasks' && step !== 'save'" span="22">
        <Steps :current="steps.indexOf(step)">
          <Step
            v-for="name in steps"
            :key="name"
            :class="{ 'cursor-pointer': canNavigate(name) }"
            :tabindex="canNavigate(name) ? 0 : -1"
            :aria-current="name === step ? 'step' : null"
            :aria-disabled="String(!canNavigate(name))"
            role="button"
            @click.native="navigate(name)"
            @keydown.enter.native.prevent="navigate(name)"
            @keydown.space.native.prevent="navigate(name)"
          >
            <template v-slot:title>
              <span :class="{ 'text-href': canNavigate(name), 'text-default': name === step }">{{ $t('term.rdm.templatesync.' + name) }}</span>
            </template>
          </Step>
        </Steps>
      </Col>
      <span v-else>{{ $t('term.rdm.templatesync.' + step) }}</span>
    </template>
    <template v-slot>
      <p v-if="retryTaskId && step !== 'tasks'" class="text-tip mb-md">{{ $t('term.rdm.templatesync.retryhint') }}</p>
      <SyncProjects
        v-if="!taskId && !retryTaskId && step !== 'tasks'"
        v-show="step === 'projects' || step === 'save'"
        ref="search"
        :request="request"
        :prompt="step === 'save'"
        @ready="ready = $event"
        @preview="preview"
        @saveOnly="$emit('saveOnly')"
      ></SyncProjects>
      <template v-if="step === 'choose' && current">
        <Tabs key="choose" v-model="projectId" :animated="false">
          <TabPane
            v-for="project in projects"
            :key="project.projectId"
            :name="String(project.projectId)"
            :label="projectLabel(project)"
          ></TabPane>
          <Button slot="extra" @click="select([])">{{ $t('page.clearselect') }}</Button>
        </Tabs>
        <p class="text-tip mb-md">{{ $t('term.rdm.templatesync.scope') }}</p>
        <Alert v-if="current.items.some(item => item.type === 'event')" type="warning">
          {{ $t('term.rdm.templatesync.tree') }}
        </Alert>
        <Alert v-if="current.errors && current.errors.length" type="error" show-icon>
          <p v-for="error in current.errors" :key="error">{{ error }}</p>
          <Button v-if="current.required && current.required.length" class="mt-sm" @click="addRequired">
            {{ $t('term.rdm.templatesync.include') }} ({{ current.required.length }})
          </Button>
        </Alert>
        <SyncChanges
          :key="current.projectId"
          :project="current"
          :items="visibleItems(current)"
          @select="select"
          @bind="bind"
        ></SyncChanges>
      </template>
      <template v-if="step === 'review'">
        <Alert type="warning" show-icon>{{ $t('term.rdm.templatesync.overwrite') }}</Alert>
        <div class="mb-md">
          <SyncOperation
            v-for="(count, action) in summary"
            :key="action"
            :action="action"
            :count="count"
          ></SyncOperation>
        </div>
        <Tabs key="review" v-model="projectId" :animated="false">
          <TabPane
            v-for="project in checked"
            :key="project.projectId"
            :name="String(project.projectId)"
            :label="projectLabel(project, true)"
          ></TabPane>
        </Tabs>
        <template v-if="reviewProject">
          <Alert
            v-for="(warning, index) in reviewProject.warnings"
            :key="index"
            type="warning"
            show-icon
          >{{ warning }}</Alert>
          <SyncChanges :key="reviewProject.projectId" :items="reviewProject.items.filter(item => reviewProject.selected.includes(item.key))"></SyncChanges>
        </template>
      </template>
      <SyncTasks
        v-if="step === 'tasks'"
        :templateId="templateId"
        :retrying="loading"
        @retry="retry"
      ></SyncTasks>
      <Loading :loadingShow="loading"></Loading>
    </template>
    <template v-slot:footer>
      <span v-if="nextHint" class="text-tip mr-md">{{ nextHint }}</span>
      <span v-else-if="step === 'choose' || step === 'review'" class="text-tip mr-md">{{ $t('term.rdm.templatesync.summary', { projects: targets.length, count: total }) }}</span>
      <Button :disabled="loading" @click="close">{{ $t(step === 'tasks' ? 'page.close' : 'page.cancel') }}</Button>
      <template v-if="step === 'save'">
        <Button @click="$emit('saveOnly')">{{ $t('term.rdm.templatesync.saveonly') }}</Button>
        <Button type="primary" :disabled="!ready" @click="step = 'projects'">{{ $t('term.rdm.templatesync.savesync') }}</Button>
      </template>
      <Button v-if="step === 'choose' || step === 'review'" :disabled="loading" @click="navigate(steps[steps.indexOf(step) - 1])">{{ $t('page.previousstep') }}</Button>
      <Button
        v-if="step === 'projects' || step === 'choose'"
        type="primary"
        :loading="loading"
        :disabled="!canNavigate(nextStep)"
        @click="navigate(nextStep)"
      >{{ $t('page.thenextstep') }}</Button>
      <template v-if="step === 'review'">
        <Button type="primary" :loading="loading" @click="submit">{{ $t(request.template ? 'term.rdm.templatesync.savesync' : 'term.rdm.templatesync.submit') }}</Button>
      </template>
    </template>
  </TsDialog>
</template>
<script>
import { prepareProject, selectionOf, visibleItems } from './sync-selection';

export default {
  components: {
    SyncOperation: () => import('./sync-operation.vue'),
    SyncChanges: () => import('./sync-changes.vue'),
    SyncProjects: () => import('./sync-projects.vue'),
    SyncTasks: () => import('./sync-tasks.vue')
  },
  props: {
    templateId: { type: [String, Number], required: true },
    draft: Object,
    mode: { type: String, required: true }
  },
  data() {
    return {
      step: this.mode,
      request: this.draft ? { templateId: this.templateId, template: this.$utils.deepClone(this.draft) } : { templateId: this.templateId },
      ready: false,
      loading: false,
      taskId: null,
      retryTaskId: null,
      projectId: null,
      projects: [],
      checked: [],
      confirmedRequest: null
    };
  },
  methods: {
    visibleItems,
    // 标签只统计当前有效差异，历史插件绑定后同步扣减重复的停用项。
    projectLabel(project, review = false) {
      return h => {
        const hasError = !!project.errors?.length;
        const count = project.selected.length;
        const warnings = review ? project.warnings || [] : [];
        const type = hasError ? 'error' : count ? 'primary' : 'normal';
        const text = review ? String(count) : count + '/' + visibleItems(project).length;
        return h('span', [
          h('span', { class: 'mr-xs' }, project.name),
          h('Badge', { props: { type, text } }),
          warnings.length > 0 && h('Tooltip', {
            class: 'ml-xs text-warning',
            props: { transfer: true, placement: 'bottom', maxWidth: 420 }
          }, [
            h('span', { class: 'tsfont-warning-s' }, String(warnings.length)),
            h('div', { slot: 'content' }, warnings.map(warning => h('p', warning)))
          ]),
          hasError && h('span', { class: 'text-error ml-xs' }, this.$t('page.error'))
        ]);
      };
    },
    close() {
      if (!this.loading) this.$emit('close');
    },
    // 可返回已完成的步骤，前进时必须依次选择项目、配置并检查依赖。
    canNavigate(name) {
      if (this.loading || name === this.step) return false;
      if (this.step === 'projects') return name === 'choose' && this.ready;
      if (name === 'review') return this.step === 'choose' && !this.nextHint;
      return true;
    },
    // 步骤条和底部按钮共用导航与校验，提交始终由确认页单独触发。
    navigate(name) {
      if (!this.canNavigate(name)) return;
      if (this.step === 'projects') return this.$refs.search.preview();
      if (name === 'review') return this.check();
      this.confirmedRequest = null;
      this.step = name;
    },
    // 回到项目列表后重新比较，只复用相同性质的操作，保留已手工选择的范围。
    preview(rows, retry = false) {
      this.projects = rows.map(row => prepareProject(row, this.projects.find(project => project.projectId === row.projectId), retry));
      this.projectId = String(this.projects[0].projectId);
      this.step = 'choose';
    },
    // 选择或绑定变化后，清除上一次检查结果，重新计算同一项目中被占用的候选。
    select(keys, project = this.current, includeDefaults = true) {
      const chosen = new Set(keys);
      // 仅首次选中新增应用时勾选其从属项，用户之后仍可逐个取消。
      if (includeDefaults) {
        const added = project.items.filter(item => item.type === 'app' && item.action === 'add' && chosen.has(item.key) && !project.selected.includes(item.key));
        project.items.forEach(item => {
          if (!item.blocked && !['disable', 'bind'].includes(item.action) && added.some(app => app.appType === item.appType)) chosen.add(item.key);
        });
      }
      project.selected = [...chosen];
      project.selected = visibleItems(project).filter(item => chosen.has(item.key) && !item.blocked && item.action !== 'conflict').map(item => item.key);
      project.errors = [];
      project.required = [];
    },
    bind(item, uuid) {
      this.$set(this.current.bindings, item.key, uuid);
      this.select(this.current.selected);
    },
    // 跨项目按业务键套用范围，不传播候选 UUID、停用意图或冲突项。
    copySelection() {
      const source = this.current;
      this.projects.forEach(project => {
        if (source === project) return;
        const keys = project.items.filter(item => {
          if (['disable', 'bind'].includes(item.action)) return project.selected.includes(item.key);
          return source.selected.includes(item.key) && source.items.some(row => row.key === item.key && row.action !== 'disable');
        }).map(item => item.key);
        this.select(keys, project, false);
      });
      this.$Message.success(this.$t('term.rdm.templatesync.copied'));
    },
    addRequired() {
      const keys = this.current.required.filter(key => this.current.items.some(item => item.key === key && !item.blocked));
      this.select([...this.current.selected, ...keys], this.current, false);
    },
    // 独立同步和重试始终读取服务端已保存的模板，未保存的草稿只随首次保存提交。
    async retry(taskId) {
      if (this.loading) return;
      this.loading = true;
      try {
        const res = await this.$api.rdm.projecttemplate.previewSyncRetry(taskId);
        if (res.Status !== 'OK') return;
        if (!res.Return.projects.length) return this.$Message.info(this.$t('page.nodata'));
        this.retryTaskId = taskId;
        this.request = { templateId: this.templateId };
        this.preview(res.Return.projects, true);
      } finally {
        this.loading = false;
      }
    },
    // 服务端使用选中操作形成的最终状态检查依赖，确认页使用同一次返回的差异和影响数量。
    async check() {
      if (this.loading || !this.total) return;
      this.loading = true;
      try {
        const params = { ...this.request, projects: this.targets.map(selectionOf) };
        const res = await this.$api.rdm.projecttemplate.checkSync(params);
        if (res.Status !== 'OK') return;
        const { projects, confirmation } = res.Return;
        this.checked = projects.map(row => {
          const project = this.projects.find(item => item.projectId === row.projectId);
          project.errors = row.errors || [];
          project.required = row.required || [];
          return { ...row, selected: project.selected };
        });
        const conflict = this.checked.find(row => row.errors && row.errors.length);
        if (conflict) {
          this.projectId = String(conflict.projectId);
          return;
        }
        if (!confirmation || !projects.length) return this.$Message.warning(this.$t('term.rdm.templatesync.failedload'));
        this.confirmedRequest = { ...params, confirmation };
        if (this.retryTaskId) this.confirmedRequest.retryTaskId = this.retryTaskId;
        // 当前项目可能没有勾选项，确认页优先展示有警告的项目。
        const first = this.checked.find(row => row.warnings?.length) || this.reviewProject || this.checked[0];
        this.projectId = String(first.projectId);
        this.step = 'review';
      } finally {
        this.loading = false;
      }
    },
    // 仅提交服务端检查过的草稿与范围，失败时必须重新检查。
    async submit() {
      if (this.loading || !this.confirmedRequest) return;
      this.loading = true;
      try {
        const res = await this.$api.rdm.projecttemplate.submitSync(this.confirmedRequest);
        if (res.Status !== 'OK') return;
        this.taskId = res.Return.taskId;
        this.retryTaskId = null;
        this.step = 'tasks';
        if (this.request.template) this.$emit('saved');
        this.$Message.success(this.$t('term.rdm.templatesync.started'));
      } finally {
        this.confirmedRequest = null;
        if (this.step === 'review') this.step = 'choose';
        this.loading = false;
      }
    }
  },
  computed: {
    // 重试时只能处理原任务的失败项目，返回入口为同步记录。
    steps() {
      return [this.retryTaskId ? 'tasks' : 'projects', 'choose', 'review'];
    },
    nextStep() {
      return this.step === 'projects' ? 'choose' : 'review';
    },
    // 在提交检查前指出可在本地判断的缺项，服务端依赖仍按完整范围校验。
    nextHint() {
      if (this.step !== 'choose') return '';
      if (!this.total) return this.$t('term.rdm.templatesync.pickchange');
      const missing = this.targets.find(project => project.items.some(row => row.action === 'bind' && project.selected.includes(row.key) && !project.bindings[row.key]));
      if (missing) return missing.name + ' · ' + this.$t('term.rdm.templatesync.missing');
      const conflict = this.targets.find(project => project.errors?.length);
      if (conflict) return conflict.name + ' · ' + this.$t('term.rdm.templatesync.fixerrors');
      return '';
    },
    reviewProject() {
      return this.checked.find(row => String(row.projectId) === this.projectId);
    },
    dialogConfig() {
      const width = { save: 'small', tasks: 'medium' };
      return { isShow: true, maskClose: false, type: this.step === 'save' ? 'modal' : 'slider', width: width[this.step] || 'huge' };
    },
    current() {
      return this.projects.find(row => String(row.projectId) === this.projectId);
    },
    targets() {
      return this.projects.filter(row => row.selected.length > 0);
    },
    total() {
      return this.targets.reduce((count, row) => count + row.selected.length, 0);
    },
    summary() {
      const result = {};
      this.checked.forEach(row => row.items.forEach(item => {
        if (row.selected.includes(item.key)) result[item.action] = (result[item.action] || 0) + 1;
      }));
      return result;
    }
  }
};
</script>
