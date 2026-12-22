import { sendSuccess } from '../utils/apiResponse.js';
import { analyzeRequirements } from '../services/analysis.service.js';

export async function analyzeProjectController(req, res, next) {
  const abortController = new AbortController();

  // Cancel upstream LLM calls if the client disconnects before response finishes.
  // Listen on the response: `req` closes once its body has been read, while
  // `res` closes on client disconnect (writableEnded === false) or completion.
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const runner = req.app.locals.analysisRunner ?? analyzeRequirements;
    const data = await runner(
      {
        title: req.body.title,
        requirements: req.body.requirements,
      },
      { signal: abortController.signal }
    );

    if (res.writableEnded) {
      return undefined;
    }

    return sendSuccess(res, data, 200);
  } catch (error) {
    if (error?.code === 'REQUEST_CANCELLED' && (res.writableEnded || res.destroyed)) {
      return undefined;
    }
    return next(error);
  } finally {
    res.off('close', handleClose);
  }
}
