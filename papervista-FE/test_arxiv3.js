import { searchArxiv } from './src/services/api.js';

const test = async () => {
    try {
        console.log("Testing searchArxiv directly with logs...");
        const arxiv = await searchArxiv("machine learning", 2);
        console.log("Arxiv results array:", arxiv);
    } catch (err) {
        console.log("Caught error:", err);
    }
};

test();
