const { Router } = require("express");
const { getProfile, login, requireAuth, updateProfile } = require("./auth.controller");

const authRouter = Router();

authRouter.post("/login", login);
authRouter.get("/profile", requireAuth, getProfile);
authRouter.patch("/profile", requireAuth, updateProfile);

module.exports = { authRouter };
