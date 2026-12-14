import axios from '../../http';

const syncPath = '/api/rest/rdm/projecttemplate/sync/';
const projecttemplate = {
  // 列表与差异按需读取，只有最终确认时才保存草稿并提交后台任务。
  searchSyncProjects(params) {
    return axios.post(syncPath + 'project/search', params);
  },
  previewSync(params) {
    return axios.post(syncPath + 'preview', params);
  },
  checkSync(params) {
    return axios.post(syncPath + 'check', params);
  },
  submitSync(params) {
    return axios.post(syncPath + 'submit', params);
  },
  searchSyncTasks(params) {
    return axios.post(syncPath + 'task/search', params);
  },
  getSyncTask(taskId) {
    return axios.post(syncPath + 'task/get', { taskId });
  },
  searchSyncDetails(params) {
    return axios.post(syncPath + 'task/detail/search', params);
  },
  // 失败重试必须使用最新模板重新预览。
  previewSyncRetry(taskId) {
    return axios.post(syncPath + 'retry/preview', { taskId });
  },
  searchProjectTemplate(params) {
    return axios.post('/api/rest/rdm/projecttemplate/search', params);
  },
  getProjectTemplateById(id) {
    return axios.post('/api/rest/rdm/projecttemplate/get', { id: id });
  },
  // 模板没有项目 ID，按目标层级及应用类型读取通知分类与默认策略。
  getNotifyPolicyConfig(params) {
    return axios.post('/api/rest/rdm/projecttemplate/notify/policy/config/get', params);
  },
  saveTemplateFromProject(params) {
    return axios.post('/api/rest/rdm/projecttemplate/savefromproject', params);
  },
  saveProjectTemplate(params) {
    return axios.post('/api/rest/rdm/projecttemplate/save', params);
  },
  deleteProjectTemplate(id) {
    return axios.post('/api/rest/rdm/projecttemplate/delete', { id: id });
  }
};
export default projecttemplate;
