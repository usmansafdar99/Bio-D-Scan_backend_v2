import { Router } from "express";
import { addBeeData, getBeeData, getBeeDataByField, addBeeDataByField, getLatestBeeData, getMonthlyBeeStats } from "../controllers/beeDataController.js";

const router = Router();

// Bee-data addition endpoint
router.post("/", addBeeData);

// Bee-data retrieval endpoint (supports ?field=A query param)
router.get("/", getBeeData);

// Realtime polling endpoint - most recent entries (supports ?limit=100&field=A)
// Must come before /field/:fieldId, otherwise "latest" would be captured as a fieldId
router.get("/latest", getLatestBeeData);

// Monthly aggregated stats for charts (supports ?year=2026&field=A)
// Must come before /field/:fieldId, otherwise "monthly" would be captured as a fieldId
router.get("/monthly", getMonthlyBeeStats);

// Bee-data retrieval by field (A, B, C, D)
router.get("/field/:fieldId", getBeeDataByField);

// Bee-data addition by field (A, B, C, D) - For hardware devices
router.post("/field/:fieldId", addBeeDataByField);

export default router;
