import orm from '../entity/orm';
import { and, desc, eq, sql } from 'drizzle-orm';
import email from '../entity/email';
import emailUtils from '../utils/email-utils';
import { isDel } from '../const/entity-const';
import BizError from '../error/biz-error';

const tempService = {

	async getCode(c, params) {

		const { uid, email: emailParam } = params || {};

		let address = String(emailParam || uid || '').trim().toLowerCase();

		if (!address) {
			throw new BizError('缺少 uid');
		}

		if (!address.includes('@')) {
			let domains = c.env.domain;
			if (typeof domains === 'string') {
				try {
					domains = JSON.parse(domains);
				} catch (e) {
					domains = [domains];
				}
			}
			if (!Array.isArray(domains) || !domains.length) {
				throw new BizError('未配置域名');
			}
			address = address + '@' + domains[0];
		}

		const rows = await orm(c).select({
			emailId: email.emailId,
			sendEmail: email.sendEmail,
			subject: email.subject,
			code: email.code,
			text: email.text,
			content: email.content,
			createTime: email.createTime,
		}).from(email)
			.where(and(
				sql`${email.toEmail} COLLATE NOCASE LIKE ${address}`,
				eq(email.isDel, isDel.NORMAL)
			))
			.orderBy(desc(email.emailId))
			.limit(5);

		for (const row of rows) {
			const code = row.code || extractCode(row);
			if (code) {
				return {
					code,
					email: address,
					subject: row.subject || '',
					from: row.sendEmail || '',
					time: row.createTime || '',
					found: true
				};
			}
		}

		const latest = rows[0];
		return {
			code: '',
			email: address,
			found: false,
			lastEmail: latest ? {
				subject: latest.subject || '',
				from: latest.sendEmail || '',
				time: latest.createTime || ''
			} : null
		};
	}

};

function extractCode(row) {
	const subject = row.subject || '';
	const body = emailUtils.formatText(row.text || '') || emailUtils.htmlToListText(row.content || '');
	const text = subject + '\n' + body;

	// 先找“验证码 / verification code”附近的数字
	const nearKeyword = /(?:验证码|验证代码|verification\s*code|code|密码)[^0-9]{0,30}(\d[\d\s\-]{3,7}\d)/i.exec(text);
	if (nearKeyword) {
		const digits = nearKeyword[1].replace(/\D/g, '');
		if (digits.length >= 4 && digits.length <= 8) {
			return digits;
		}
	}

	const six = /\b\d{6}\b/.exec(text);
	if (six) {
		return six[0];
	}

	const any = /\b\d{4,8}\b/.exec(text);
	if (any) {
		return any[0];
	}

	return '';
}

export default tempService;
