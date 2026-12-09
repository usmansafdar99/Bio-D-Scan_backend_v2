import BeeData from "../models/beeData.js";

// POST: Add new bee data
export const addBeeData = async (req, res) => {
  try {
    console.log("🚀 ~ addBeeData ~ req.body:", req.body);
    const beeData = new BeeData(req.body);
    console.log("🚀 ~ addBeeData ~ beeData:", beeData);
    const savedData = await beeData.save();
    res.status(201).json(savedData);
  } catch (error) {
    console.error("Error saving bee data:", error);
    res.status(500).json({ error: "Failed to add bee data" });
  }
};

// GET: Retrieve bee data entries (most recent first), optionally filtered by field
export const getBeeData = async (req, res) => {
  try {
    const { field } = req.query;

    // Build query filter
    const filter = {};
    if (field && ["A", "B", "C", "D"].includes(field.toUpperCase())) {
      filter.Field = field.toUpperCase();
    }

    const data = await BeeData.find(filter)
      .sort({ createdAt: -1 }) // newest first
      .limit(1000) // cap at 1,000 documents
      .lean() // return plain JS objects (faster)
      .exec();

    res.status(200).json({ message: "Data fetched successfully", data });
  } catch (error) {
    console.error("Error fetching bee data:", error);
    res.status(500).json({ error: "Failed to fetch bee data" });
  }
};

// GET: Retrieve the most recent bee data entries for realtime polling
// e.g. GET /api/bee-data/latest?limit=100&field=A
// Same response shape as getBeeData: { message, data: [...] }
export const getLatestBeeData = async (req, res) => {
  try {
    const { field } = req.query;
    let limit = parseInt(req.query.limit, 10);
    if (Number.isNaN(limit) || limit <= 0) {
      limit = 100;
    }
    if (limit > 500) {
      limit = 500;
    }

    // Build query filter (only apply the field filter when it is valid)
    const filter = {};
    if (field && ["A", "B", "C", "D"].includes(field.toUpperCase())) {
      filter.Field = field.toUpperCase();
    }

    const data = await BeeData.find(filter)
      .sort({ createdAt: -1 }) // newest first
      .limit(limit)
      .lean() // return plain JS objects (faster)
      .exec();

    res.status(200).json({ message: "Data fetched successfully", data });
  } catch (error) {
    console.error("Error fetching latest bee data:", error);
    res.status(500).json({ error: "Failed to fetch latest bee data" });
  }
};

// GET: Monthly aggregated bee stats for a year (for charts)
// e.g. GET /api/bee-data/monthly?year=2026&field=A
// Aggregates on createdAt (not the String Date field, which is unreliable
// for sorting). Returns 12 entries (Jan-Dec), missing months filled with zeros.
export const getMonthlyBeeStats = async (req, res) => {
  try {
    const currentYear = new Date().getFullYear();
    let year = currentYear;
    if (req.query.year !== undefined) {
      year = parseInt(req.query.year, 10);
      if (Number.isNaN(year) || year < 2000 || year > 2100) {
        return res.status(400).json({ error: "Invalid year" });
      }
    }

    const { field } = req.query;
    const fieldFilter =
      field && ["A", "B", "C", "D"].includes(field.toUpperCase())
        ? field.toUpperCase()
        : null;

    const start = new Date(Date.UTC(year, 0, 1));
    const end = new Date(Date.UTC(year + 1, 0, 1));

    const match = { createdAt: { $gte: start, $lt: end } };
    if (fieldFilter) {
      match.Field = fieldFilter;
    }

    const aggregated = await BeeData.aggregate([
      { $match: match },
      {
        $group: {
          _id: { month: { $month: "$createdAt" } },
          honeyBee: { $sum: "$Honey Bee" },
          bumbleBee: { $sum: "$Bumble Bee" },
          ladyBug: { $sum: "$Lady Bug" },
          totalCount: { $sum: "$Total Count" },
          avgTemperature: { $avg: "$Temperature (C)" },
          avgHumidity: { $avg: "$Humidity (%)" },
          records: { $sum: 1 },
        },
      },
      { $sort: { "_id.month": 1 } },
    ]).exec();

    const monthLabels = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    const data = monthLabels.map((monthLabel, index) => {
      const month = index + 1;
      const found = aggregated.find((entry) => entry._id.month === month);
      const honeyBee = found ? found.honeyBee : 0;
      const bumbleBee = found ? found.bumbleBee : 0;
      const ladyBug = found ? found.ladyBug : 0;
      const totalCount = found ? found.totalCount : 0;
      const records = found ? found.records : 0;

      // Shannon diversity index from the species proportions.
      // H = -sum(p * ln(p)); 0 when there are no observations.
      let shannonIndex = 0;
      const speciesTotal = honeyBee + bumbleBee + ladyBug;
      if (speciesTotal > 0) {
        const proportions = [honeyBee, bumbleBee, ladyBug]
          .map((count) => count / speciesTotal)
          .filter((p) => p > 0);
        shannonIndex = -proportions.reduce(
          (sum, p) => sum + p * Math.log(p),
          0
        );
      }

      return {
        month,
        monthLabel,
        honeyBee,
        bumbleBee,
        ladyBug,
        totalCount,
        avgTemperature:
          found && found.avgTemperature !== null
            ? Number(found.avgTemperature.toFixed(2))
            : 0,
        avgHumidity:
          found && found.avgHumidity !== null
            ? Number(found.avgHumidity.toFixed(2))
            : 0,
        records,
        shannonIndex: Number(shannonIndex.toFixed(4)),
      };
    });

    res.status(200).json({
      message: "Monthly bee stats fetched successfully",
      year,
      field: fieldFilter,
      data,
    });
  } catch (error) {
    console.error("Error fetching monthly bee stats:", error);
    res.status(500).json({ error: "Failed to fetch monthly bee stats" });
  }
};

// GET: Retrieve bee data by specific field (A, B, C, D)
export const getBeeDataByField = async (req, res) => {
  try {
    const { fieldId } = req.params;

    // Validate field parameter
    if (!fieldId || !["A", "B", "C", "D"].includes(fieldId.toUpperCase())) {
      return res.status(400).json({ error: "Invalid field. Must be A, B, C, or D" });
    }

    const data = await BeeData.find({ Field: fieldId.toUpperCase() })
      .sort({ createdAt: -1 })
      .limit(1000)
      .lean()
      .exec();

    res.status(200).json({ message: "Data fetched successfully", data });
  } catch (error) {
    console.error("Error fetching bee data by field:", error);
    res.status(500).json({ error: "Failed to fetch bee data" });
  }
};

// POST: Add bee data for a specific field (A, B, C, D) - Used by hardware devices
export const addBeeDataByField = async (req, res) => {
  try {
    const { fieldId } = req.params;

    // Validate field parameter
    if (!fieldId || !["A", "B", "C", "D"].includes(fieldId.toUpperCase())) {
      return res.status(400).json({ error: "Invalid field. Must be A, B, C, or D" });
    }

    // Add Field to the request body
    const dataWithField = {
      ...req.body,
      Field: fieldId.toUpperCase()
    };

    console.log(`🚀 ~ addBeeDataByField ~ Field ${fieldId}:`, dataWithField);

    const beeData = new BeeData(dataWithField);
    const savedData = await beeData.save();

    res.status(201).json({ message: `Data added successfully for Field ${fieldId.toUpperCase()}`, data: savedData });
  } catch (error) {
    console.error("Error saving bee data by field:", error);
    res.status(500).json({ error: "Failed to add bee data" });
  }
};
