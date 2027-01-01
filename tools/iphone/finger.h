#import <UIKit/UIKit.h>
/// Fingers on the glass, as the phone gives them to its apps: each {x, y} in the window's points, in the same order from "down" to "up".
/// `phase`: "down", "move", "up"; "cancel", the phone taking them away. Returns what is wrong, or nil.
NSString * _Nullable fingers(NSString * _Nonnull phase, NSArray<NSValue *> * _Nonnull at, UIWindow * _Nonnull window);
