const { Router } = require("express");
const { requireAuth } = require("../auth/auth.controller");
const { uploadImage } = require("../../shared/uploads");
const {
  createVideo,
  deleteVideo,
  getVideo,
  listVideos,
  moveVideo,
  updateVideo,
} = require("./health-videos.controller");

const healthVideosRouter = Router();

healthVideosRouter.get("/", listVideos);
healthVideosRouter.post("/", requireAuth, uploadImage("image"), createVideo);
healthVideosRouter.patch("/:id/move", requireAuth, moveVideo);
healthVideosRouter.get("/:id", getVideo);
healthVideosRouter.patch("/:id", requireAuth, uploadImage("image"), updateVideo);
healthVideosRouter.delete("/:id", requireAuth, deleteVideo);

module.exports = { healthVideosRouter };
