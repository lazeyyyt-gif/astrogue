This project requires an oop approach, a worker side will act as the software's logic backend and the client side will act as the frontend where all the visuals are displayed, the worker side will be the ending decision of what the client will display and do.

The worker side will use a workerFactory module which gets all worker sided services and initializes them if not already by checking an initialized boolean in their attributes, the worker services are centralized implementations of smaller classes.

The services are going to be stored in a folder named 'transactional', the workerFactory will be in a folder named 'worker' which is the root of the worker side, the worker sided classes will be stored in a folder named 'classes'.

All lua code uses a strict no comments and follow the PascalCase policy for module names and the camelCase policy for everything else in the code.
