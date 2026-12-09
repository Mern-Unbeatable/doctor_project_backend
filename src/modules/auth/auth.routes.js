const { Router } = require("express");
const { getProfile, login, logout, requireAuth, sendOtp, updateProfile } = require("./auth.controller");

const authRouter = Router();

authRouter.post("/otp", sendOtp);
authRouter.post("/login", login);
authRouter.post("/logout", requireAuth, logout);
authRouter.get("/profile", requireAuth, getProfile);
authRouter.patch("/profile", requireAuth, updateProfile);

module.exports = { authRouter };
