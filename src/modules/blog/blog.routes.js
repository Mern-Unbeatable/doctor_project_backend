const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadNamedImages } = require("../../shared/uploads");
const { createPost, deletePost, getPost, listPosts, updatePost } = require("./blog.controller");

const blogImages = uploadNamedImages([
  { name: "image", maxCount: 1 },
  { name: "sectionImage", maxCount: 30 },
]);

const blogRouter = Router();

blogRouter.get("/", listPosts);
blogRouter.post("/", requireAuth, blogImages, createPost);
blogRouter.get("/:id", getPost);
blogRouter.patch("/:id", requireAuth, blogImages, updatePost);
blogRouter.delete("/:id", requireAuth, deletePost);

module.exports = { blogRouter };
