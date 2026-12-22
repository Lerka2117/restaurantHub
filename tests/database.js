const {Pool}=require('pg');
const pool=new Pool({connectionString:process.env.QA_DSN ||
  'postgresql://restauranthub:local-development@127.0.0.1:5549/restauranthub',connectionTimeoutMillis:3000,
  allowExitOnIdle:true});
async function localData(work) {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await work(client);
    await client.query('COMMIT');
  } catch(error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {client.release();}
}
async function removeAccount(email) {
  await localData(async db=>{
    const account=await db.query('SELECT id FROM customer WHERE email=$1',[email]);
    if (!account.rowCount) return;
    const ids=[account.rows[0].id];
    for (const sql of [
      'DELETE FROM refund WHERE payment_id IN (SELECT p.id FROM payment p JOIN orders o ON p.order_id=o.id WHERE o.customer_id=$1)',
      'DELETE FROM payment WHERE order_id IN (SELECT id FROM orders WHERE customer_id=$1)',
      'DELETE FROM order_item WHERE order_id IN (SELECT id FROM orders WHERE customer_id=$1)',
      'DELETE FROM orders WHERE customer_id=$1', 'DELETE FROM cart WHERE customer_id=$1',
      'DELETE FROM customer WHERE id=$1']) await db.query(sql,ids);
  });
}
module.exports={pool,removeAccount,localData};
