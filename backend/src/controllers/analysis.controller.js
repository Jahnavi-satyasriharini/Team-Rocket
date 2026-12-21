import { sendSuccess } from '../utils/apiResponse.js';
import { analyzeRequirements } from '../services/analysis.service.js';

export async function analyzeProjectController(req, res, next) {
  const abortController = new AbortController();

  // Cancel upstream LLM calls if the client disconnects before response finishes.
  const handleClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  req.on('close', handleClose);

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
    if (error?.code === 'REQUEST_CANCELLED' && res.writableEnded) {
      return undefined;
    }
    return next(error);
  } finally {
    req.off('close', handleClose);
  }
}
