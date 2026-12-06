const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const blogService = require("./blog.service");
const { parseBlogBody, parseListQuery } = require("./blog.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function postId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "ব্লগ পাওয়া যায়নি।" : "Blog post not found.");
  }
  return req.params.id;
}

function postedFiles(req) {
  const files = req.files || {};
  return {
    image: files.image && files.image[0],
    sectionImages: files.sectionImage || [],
  };
}

async function listPosts(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await blogService.listPosts(query));
  } catch (error) {
    next(error);
  }
}

async function getPost(req, res, next) {
  try {
    res.json(await blogService.getPost(req.params.id, req.locale));
  } catch (error) {
    next(error);
  }
}

async function createPost(req, res, next) {
  try {
    const body = parseBlogBody(req.body, req.locale, false);
    const post = await blogService.createPost(req.authUser, body, postedFiles(req), publicBase(req), req.locale);
    res.status(201).json(post);
  } catch (error) {
    next(error);
  }
}

async function updatePost(req, res, next) {
  try {
    const body = parseBlogBody(req.body, req.locale, true);
    res.json(
      await blogService.updatePost(req.authUser, postId(req), body, postedFiles(req), publicBase(req), req.locale),
    );
  } catch (error) {
    next(error);
  }
}

async function deletePost(req, res, next) {
  try {
    res.json(await blogService.deletePost(req.authUser, postId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listPosts, getPost, createPost, updatePost, deletePost };
