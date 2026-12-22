import http from 'k6/http';
import { check, sleep } from 'k6';
export const options={vus:5,duration:'15s',thresholds:{
  http_req_failed:['rate<0.01'],http_req_duration:['p(95)<300'],checks:['rate==1'],
}};
export default function(){
  const response=http.get(`${__ENV.BASE_URL}/api/v1/menu?restaurantId=1&page=1&size=3`);
  check(response,{'200':r=>r.status===200,'3 блюда':r=>r.status===200&&r.json().length===3});
  sleep(0.25);
}
