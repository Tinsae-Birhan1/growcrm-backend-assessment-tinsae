import User from '../models/user.js'
import Lead from '../models/lead.js'
import { createError } from '../utils/error.js'
import bcrypt from 'bcryptjs'
import validator from 'validator'

const PHONE_REGEX = /^\+?\d{10,15}$/
const CNIC_REGEX = /^(\d{13}|\d{5}-\d{7}-\d)$/

const isValidPhone = (phone) => PHONE_REGEX.test(String(phone).trim())
const isValidCNIC = (cnic) => CNIC_REGEX.test(String(cnic).trim())

const sanitizeUser = (user) => {
    if (!user) return user
    const { password, ...userWithoutPassword } = user.toObject ? user.toObject() : user
    return userWithoutPassword
}

const sanitizeUsers = (users) => users.map(sanitizeUser)

export const getUsers = async (req, res, next) => {
    try {

        const users = await User.find()
        res.status(200).json({ result: sanitizeUsers(users), message: 'users fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const getUser = async (req, res, next) => {
    try {

        const { userId } = req.params
        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(404, 'User not exist'))

        res.status(200).json({ result: sanitizeUser(findedUser), message: 'user fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const filterUser = async (req, res, next) => {
    const { startingDate, endingDate, ...filters } = req.query;
    try {
        let query = await User.find(filters)

        // Check if startingDate is provided and valid
        if (startingDate && isValidDate(startingDate)) {
            const startDate = new Date(startingDate);
            startDate.setHours(0, 0, 0, 0);

            // Add createdAt filtering for startingDate
            query = query.where('createdAt').gte(startDate);
        }

        // Check if endingDate is provided and valid
        if (endingDate && isValidDate(endingDate)) {
            const endDate = new Date(endingDate);
            endDate.setHours(23, 59, 59, 999);

            // Add createdAt filtering for endingDate
            if (query.model.modelName === 'User') { // Check if the query has not been executed yet
                query = query.where('createdAt').lte(endDate);
            }
        }
        if (query.length > 0) {
            query = await query.populate('userId').exec();
        }
        res.status(200).json({ result: sanitizeUsers(query) });

    } catch (error) {
        next(createError(500, error.message));
    }
};


export const getClients = async (req, res, next) => {
    try {

        const findedClients = await User.find({ role: 'client' })
        res.status(200).json({ result: sanitizeUsers(findedClients), message: 'clients fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))

    }
}

export const getEmployeeClients = async (req, res, next) => {
    try {
        let allClients = await User.find({ role: 'client' })
        const employeeLeads = await Lead.find({ allocatedTo: { $in: req.user?._id }, isArchived: false })

        // Filter clients based on the condition
        allClients = allClients.filter((client) => {
            return employeeLeads.findIndex(lead => lead.clientPhone.toString() === client.phone.toString()) !== -1
        });

        res.status(200).json({ result: sanitizeUsers(allClients), message: 'clients fetched successfully', success: true });
    } catch (err) {
        next(createError(500, err.message));
    }
};

export const getEmployees = async (req, res, next) => {
    try {

        const findedEmployees = await User.find({ role: 'employee' })
        res.status(200).json({ result: sanitizeUsers(findedEmployees), message: 'employees fetched seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const createClient = async (req, res, next) => {
    try {
        const { firstName, lastName, username, phone, email, city, CNIC } = req.body

        if (!firstName || !lastName || !username || !phone) {
            return next(createError(400, 'Make sure to provide all the fields'))
        }
        if (email && !validator.isEmail(email)) {
            return next(createError(400, 'Invalid Email Address'))
        }
        if (!isValidPhone(phone)) {
            return next(createError(400, 'Invalid phone number'))
        }
        if (CNIC && !isValidCNIC(CNIC)) {
            return next(createError(400, 'Invalid CNIC format'))
        }

        if (email) {
            const findedUser = await User.findOne({ email })
            if (findedUser) return next(createError(400, 'Email already exist'))
        }

        const existingUsername = await User.findOne({ username })
        if (existingUsername) return next(createError(400, 'Username already exist'))

        const result = await User.create({ firstName, lastName, username, phone, email, city, CNIC, role: 'client' })
        res.status(200).json({ result: sanitizeUser(result), message: 'client created seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}
export const createEmployee = async (req, res, next) => {
    try {
        const { firstName, lastName, username, password, phone, email, city, CNIC } = req.body

        if (!firstName || !lastName || !username || !password || !phone) {
            return next(createError(400, 'Make sure to provide all the fields'))
        }
        if (email && !validator.isEmail(email)) {
            return next(createError(400, 'Invalid Email Address'))
        }
        if (!isValidPhone(phone)) {
            return next(createError(400, 'Invalid phone number'))
        }
        if (CNIC && !isValidCNIC(CNIC)) {
            return next(createError(400, 'Invalid CNIC format'))
        }
        if (password.length < 6) {
            return next(createError(400, 'Password must be at least 6 characters'))
        }

        const findedUser = await User.findOne({ username })
        if (findedUser) return next(createError(400, 'Username already exist'))

        if (email) {
            const existingEmail = await User.findOne({ email })
            if (existingEmail) return next(createError(400, 'Email already exist'))
        }

        const hashedPassword = await bcrypt.hash(password, 12)

        const result = await User.create({ firstName, lastName, username, password: hashedPassword, phone, email, city, CNIC, role: 'employee' })
        res.status(200).json({ result: sanitizeUser(result), message: 'employee created seccessfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const updateRole = async (req, res, next) => {
    try {

        const { userId } = req.params
        const { role } = req.body

        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(401, 'User not exist'))

        const updatedUser = await User.findByIdAndUpdate(userId, { role }, { new: true })
        res.status(200).json({ reuslt: sanitizeUser(updatedUser), message: 'Role updated successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const updateUser = async (req, res, next) => {
    try {
        const { userId } = req.params
        const { firstName, lastName, username, email, phone, city, CNIC } = req.body
        const updateData = {}

        if (firstName !== undefined) {
            if (!String(firstName).trim()) return next(createError(400, 'First name is required'))
            updateData.firstName = firstName
        }
        if (lastName !== undefined) {
            if (!String(lastName).trim()) return next(createError(400, 'Last name is required'))
            updateData.lastName = lastName
        }
        if (username !== undefined) {
            if (!String(username).trim()) return next(createError(400, 'Username is required'))
            updateData.username = username
        }
        if (email !== undefined) {
            if (email && !validator.isEmail(email)) {
                return next(createError(400, 'Invalid Email Address'))
            }
            updateData.email = email
        }
        if (phone !== undefined) {
            if (!isValidPhone(phone)) {
                return next(createError(400, 'Invalid phone number'))
            }
            updateData.phone = phone
        }
        if (city !== undefined) updateData.city = city
        if (CNIC !== undefined) {
            if (CNIC && !isValidCNIC(CNIC)) {
                return next(createError(400, 'Invalid CNIC format'))
            }
            updateData.CNIC = CNIC
        }

        if (!Object.keys(updateData).length) {
            return next(createError(400, 'Provide at least one field to update'))
        }

        if (updateData.email && !validator.isEmail(updateData.email)) {
            return next(createError(400, 'Invalid Email Address'))
        }

        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(404, 'User not exist'))

        if (updateData.username && updateData.username !== findedUser.username) {
            const existingUsername = await User.findOne({ username: updateData.username })
            if (existingUsername) return next(createError(400, 'Username already exist'))
        }

        if (updateData.email && updateData.email !== findedUser.email) {
            const existingEmail = await User.findOne({ email: updateData.email })
            if (existingEmail) return next(createError(400, 'Email already exist'))
        }

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            updateData,
            { new: true }
        )
        res.status(200).json({ result: sanitizeUser(updatedUser), message: 'User updated successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const deleteUser = async (req, res, next) => {
    try {
        const { userId } = req.params
        const findedUser = await User.findById(userId)
        if (!findedUser) return next(createError(400, 'User not exist'))

        const deletedUser = await User.findByIdAndDelete(userId)
        res.status(200).json({ result: sanitizeUser(deletedUser), message: 'User deleted successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}

export const deleteWholeCollection = async (req, res, next) => {
    try {

        const result = await User.deleteMany()
        res.status(200).json({ result, message: 'User collection deleted successfully', success: true })

    } catch (err) {
        next(createError(500, err.message))
    }
}
