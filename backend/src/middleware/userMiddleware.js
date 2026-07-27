const jwt = require("jsonwebtoken");
const User = require("../models/user");
const redisClient = require("../config/redis")

const userMiddleware = async (req,res,next)=>{

    try{
        
        const {token} = req.cookies;
        if(!token)
            throw new Error("Token is not persent");

        const payload = jwt.verify(token,process.env.JWT_KEY);

        const {_id} = payload;

        if(!_id){
            throw new Error("Invalid token");
        }

        const result = await User.findById(_id);

        if(!result){
            throw new Error("User Doesn't Exist");
        }

        // Redis ke blockList mein persent toh nahi hai

        try {
          const isBlocked = await redisClient.exists(`token:${token}`);
            if (isBlocked) throw new Error("Invalid Token");
            } catch (err) {
            if (err.message === 'Invalid Token') throw err;   // asli blocklist hit
            console.warn('Blocklist check skipped:', err.message);  // Redis down
        }

req.result = result;
next();
    }
    catch(err){
        res.status(401).send("Error: "+ err.message)
    }

}


module.exports = userMiddleware;
