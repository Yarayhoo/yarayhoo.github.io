/** 数据访问层：所有对云数据库的操作集中在这里 */
import { cloud } from './cloud.js';

export class ApiError extends Error {
  constructor(message, code = '', cause = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.cause = cause;
  }
}

function mapError(error) {
  const code = error?.code || '';
  if (code === '42501') return new ApiError('没有权限执行此操作。', code, error);
  if (code === '23505') return new ApiError('记录已存在，请勿重复提交。', code, error);
  if (code === '23503') return new ApiError('关联的文章不存在或已被删除。', code, error);
  if (code === '42P01') return new ApiError('数据表尚未准备好，请联系站长。', code, error);
  if (code === 'PGRST116') return new ApiError('内容不存在或已被删除。', code, error);
  return new ApiError('操作失败，请稍后重试。', code, error);
}

async function run(query) {
  let result;
  try {
    result = await query;
  } catch (error) {
    console.error('[blog] request error', error);
    return { data: null, error };
  }
  if (result.error) {
    console.error('[blog] database error', result.error.code || '', result.error.message || result.error);
  }
  return result;
}

/* ------------------------------ 文章 ------------------------------ */

export async function fetchPublishedPosts() {
  const { data, error } = await run(
    cloud.database
      .from('posts')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
  );
  if (error) throw mapError(error);
  return data || [];
}

export async function fetchPost(id) {
  const postId = Number(id);
  if (!Number.isFinite(postId)) return null;
  const { data, error } = await run(
    cloud.database.from('posts').select('*').eq('id', postId).maybeSingle()
  );
  if (error) throw mapError(error);
  return data || null;
}

export async function fetchDraftPosts() {
  const { data, error } = await run(
    cloud.database
      .from('posts')
      .select('*')
      .eq('published', false)
      .order('created_at', { ascending: false })
  );
  if (error) throw mapError(error);
  return data || [];
}

export async function createPost(payload) {
  const { data, error } = await run(cloud.database.from('posts').insert(payload).select());
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('发布失败：没有权限或内容不完整。');
  return data[0];
}

export async function updatePost(id, payload) {
  const { data, error } = await run(
    cloud.database
      .from('posts')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', Number(id))
      .select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('保存失败：文章不存在或你没有权限。');
  return data[0];
}

export async function deletePost(id) {
  const { data, error } = await run(
    cloud.database.from('posts').delete().eq('id', Number(id)).select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('删除失败：文章不存在或你没有权限。');
  return true;
}

/* ------------------------------ 评论 ------------------------------ */

export async function fetchCommentsSummary() {
  const { data, error } = await run(cloud.database.from('comments').select('id, post_id'));
  if (error) throw mapError(error);
  return data || [];
}

export async function fetchCommentsForPost(postId) {
  const { data, error } = await run(
    cloud.database
      .from('comments')
      .select('*')
      .eq('post_id', Number(postId))
      .order('created_at', { ascending: true })
  );
  if (error) throw mapError(error);
  return data || [];
}

export async function fetchMyComments(userId) {
  if (!userId) return [];
  const { data, error } = await run(
    cloud.database
      .from('comments')
      .select('*')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
  );
  if (error) throw mapError(error);
  return data || [];
}

export async function createComment(payload) {
  const { data, error } = await run(cloud.database.from('comments').insert(payload).select());
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('评论发布失败：请确认已登录后重试。');
  return data[0];
}

export async function deleteComment(id) {
  const { data, error } = await run(
    cloud.database.from('comments').delete().eq('id', Number(id)).select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('删除失败：评论不存在或你没有权限。');
  return true;
}

/* ------------------------------ 用户资料 ------------------------------ */

export async function fetchProfiles() {
  const { data, error } = await run(cloud.database.from('profiles').select('*'));
  if (error) throw mapError(error);
  return data || [];
}

export async function saveProfile(payload) {
  const { data, error } = await run(
    cloud.database.from('profiles').upsert(payload, { onConflict: 'owner_id' }).select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('保存失败：没有权限或资料不完整。');
  return data[0];
}

/* ------------------------------ 站点设置 ------------------------------ */

export async function fetchSiteSettings() {
  const { data, error } = await run(
    cloud.database.from('site_settings').select('*').eq('id', 1).maybeSingle()
  );
  if (error) throw mapError(error);
  return data || null;
}

export async function saveSiteSettings(payload) {
  const { data, error } = await run(
    cloud.database
      .from('site_settings')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('保存失败：只有站长可以修改站点设置。');
  return data[0];
}

/* ------------------------------ 内容管理 ------------------------------ */

export async function deleteAllPosts() {
  const { data, error } = await run(
    cloud.database.from('posts').delete().gt('id', 0).select('id')
  );
  if (error) throw mapError(error);
  return data || [];
}

/* ------------------------------ 站长身份 ------------------------------ */

export async function fetchSiteRoles() {
  const { data, error } = await run(cloud.database.from('site_roles').select('*'));
  if (error) throw mapError(error);
  return data || [];
}

export async function claimAdminRole() {
  const { data, error } = await run(
    cloud.database.from('site_roles').insert({ role: 'admin' }).select()
  );
  if (error) throw mapError(error);
  if (!data || !data.length) throw new ApiError('认领失败，请稍后重试。');
  return data[0];
}
