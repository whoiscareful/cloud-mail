import app from '../hono/hono';
import result from '../model/result';
import tempService from '../service/temp-service';

app.get('/public/getCode', async (c) => {
	const data = await tempService.getCode(c, c.req.query());
	return c.json(result.ok(data));
});
