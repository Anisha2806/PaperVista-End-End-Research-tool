import { searchArxiv, searchIEEEPublic } from './src/services/api.js';

const test = async () => {
    console.log("Testing searchArxiv...");
    const arxiv = await searchArxiv("machine learning", 2);
    console.log("Arxiv results:", arxiv.length);

    console.log("Testing searchIEEEPublic...");
    const ieee = await searchIEEEPublic("machine learning", 2);
    console.log("IEEE results:", ieee.length);
};

test();
