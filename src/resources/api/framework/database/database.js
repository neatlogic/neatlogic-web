import axios from '../../http';

const database = {
  searchDatabaseList(params) {
    return axios.post('/api/rest/database/search', params);
  },
  getDatabaseById(params) {
    return axios.post('/api/rest/database/get', params);
  },
  deleteDatabaseById(params) {
    return axios.post('/api/rest/database/delete', params);
  },
  saveDatabase(params) {
    return axios.post('/api/rest/database/save', params);
  },
  testDatabaseById(params) {
    return axios.post('/api/rest/database/test', params);
  },
  // 最多十条查询顺序执行，独立等待上限为 360 秒；错误仍沿用现有局部业务处理。
  queryDatabase(params) {
    return axios.post('/api/rest/database/query', params, { timeout: 360000, localBusinessError: true });
  }
};

export default database;
