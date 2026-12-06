const { HttpError } = require("../../shared/http/errors");
const { publicBase } = require("../../shared/uploads");
const healthVideoService = require("./health-videos.service");
const { parseListQuery, parseMove, parseVideoBody } = require("./health-videos.validation");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function videoId(req) {
  if (!UUID.test(req.params.id || "")) {
    throw new HttpError(404, req.locale === "bn" ? "স্বাস্থ্য ভিডিও পাওয়া যায়নি।" : "Health video not found.");
  }
  return req.params.id;
}

async function listVideos(req, res, next) {
  try {
    const query = parseListQuery(req.query, req.locale);
    res.json(await healthVideoService.listVideos(query));
  } catch (error) {
    next(error);
  }
}

async function getVideo(req, res, next) {
  try {
    res.json(await healthVideoService.getVideo(videoId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function createVideo(req, res, next) {
  try {
    const body = parseVideoBody(req.body, req.locale, false);
    const row = await healthVideoService.createVideo(
      req.authUser,
      body,
      req.file,
      publicBase(req),
      req.locale,
    );
    res.status(201).json(row);
  } catch (error) {
    next(error);
  }
}

async function updateVideo(req, res, next) {
  try {
    const body = parseVideoBody(req.body, req.locale, true);
    res.json(
      await healthVideoService.updateVideo(
        req.authUser,
        videoId(req),
        body,
        req.file,
        publicBase(req),
        req.locale,
      ),
    );
  } catch (error) {
    next(error);
  }
}

async function deleteVideo(req, res, next) {
  try {
    res.json(await healthVideoService.deleteVideo(req.authUser, videoId(req), req.locale));
  } catch (error) {
    next(error);
  }
}

async function moveVideo(req, res, next) {
  try {
    const body = parseMove(req.body, req.locale);
    res.json(await healthVideoService.moveVideo(req.authUser, videoId(req), body.direction, req.locale));
  } catch (error) {
    next(error);
  }
}

module.exports = { listVideos, getVideo, createVideo, updateVideo, deleteVideo, moveVideo };
