// A simulated iPhone has no finger of its own, and a page's made-up touches are nobody's: WebKit scrolls, selects and zooms with the phone's. So they
// are made here as the glass makes them, with what UIKit keeps for itself (the way of KIF, github.com/kif-framework/KIF, for years). In this tool only.
#import "finger.h"
#import <dlfcn.h>
#import <mach/mach_time.h>

@interface UITouch (Ours)
- (void)setWindow:(UIWindow *)window; - (void)setView:(UIView *)view; - (void)setGestureView:(UIView *)view; - (void)setTapCount:(NSUInteger)n;
- (void)setPhase:(UITouchPhase)phase; - (void)setTimestamp:(NSTimeInterval)time; - (void)_setIsFirstTouchForView:(BOOL)first;
- (void)_setLocationInWindow:(CGPoint)at resetPrevious:(BOOL)reset; - (void)_setHidEvent:(CFTypeRef)event;
@end
@interface UIApplication (Ours)
- (UIEvent *)_touchesEvent;
@end
@interface UIEvent (Ours)
- (void)_clearTouches; - (void)_addTouch:(UITouch *)touch forDelayedDelivery:(BOOL)later; - (void)_setHIDEvent:(CFTypeRef)event;
@end

typedef CFTypeRef (*Hand)(CFAllocatorRef, uint64_t, uint32_t, uint32_t, uint32_t, uint32_t, uint32_t, double, double, double, double, double, Boolean, Boolean, uint32_t);
typedef CFTypeRef (*Finger)(CFAllocatorRef, uint64_t, uint32_t, uint32_t, uint32_t, double, double, double, double, double, double, double, double, double, double, Boolean, Boolean, uint32_t);
typedef void (*Append)(CFTypeRef, CFTypeRef, uint32_t);
typedef void (*Set)(CFTypeRef, uint32_t, CFIndex);
enum { HAND = 3, RANGE = 1, TOUCH = 2, POSITION = 4, ON_THE_GLASS = (11 << 16) + 25 };

static void *kit(const char *name){
  static void *lib; if(!lib) lib = dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_NOW);
  return lib ? dlsym(lib, name) : NULL;
}
// What the glass says, under the touches: WebKit's gestures ask for it.
static CFTypeRef glass(NSArray<UITouch *> *touches){
  Hand hand = kit("IOHIDEventCreateDigitizerEvent"); Finger finger = kit("IOHIDEventCreateDigitizerFingerEventWithQuality"); Append append = kit("IOHIDEventAppendEvent"); Set set = kit("IOHIDEventSetIntegerValue");
  if(!hand || !finger || !append || !set) return NULL;
  uint64_t now = mach_absolute_time();
  CFTypeRef all = hand(kCFAllocatorDefault, now, HAND, 0, 0, TOUCH, 0, 0, 0, 0, 0, 0, false, true, 0);
  set(all, ON_THE_GLASS, 1);
  [touches enumerateObjectsUsingBlock:^(UITouch *t, NSUInteger i, BOOL *stop){
    CGPoint at = [t locationInView:t.window]; BOOL on = t.phase != UITouchPhaseEnded && t.phase != UITouchPhaseCancelled;
    CFTypeRef one = finger(kCFAllocatorDefault, now, (uint32_t)i + 1, 2, t.phase == UITouchPhaseMoved ? POSITION : RANGE | TOUCH, at.x, at.y, 0, 0, 0, 5, 5, 1, 1, 1, on, on, 0);
    set(one, ON_THE_GLASS, 1); append(all, one, 0); CFRelease(one);
  }];
  return all;
}

NSString *fingers(NSString *phase, NSArray<NSValue *> *at, UIWindow *window){
  static NSMutableArray<UITouch *> *held;
  if(!held) held = [NSMutableArray new];
  NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
  if([phase isEqual:@"down"]){
    // One more finger joins those there: the others are still.
    for(UITouch *t in held){ [t setPhase:UITouchPhaseStationary]; [t setTimestamp:now]; }
    for(NSUInteger i = held.count; i < at.count; i++){
      CGPoint p = at[i].CGPointValue; UIView *under = [window hitTest:p withEvent:nil]; UITouch *t = [UITouch new];
      if(!under) return @"nothing there";
      [t setWindow:window]; [t setTapCount:1]; [t _setLocationInWindow:p resetPrevious:YES]; [t setView:under]; [t setPhase:UITouchPhaseBegan];
      if([t respondsToSelector:@selector(_setIsFirstTouchForView:)]) [t _setIsFirstTouchForView:YES];
      [t setTimestamp:now]; if([t respondsToSelector:@selector(setGestureView:)]) [t setGestureView:under];
      [held addObject:t];
    }
  }else{
    if(!held.count) return @"no finger is down";
    BOOL move = [phase isEqual:@"move"];
    [held enumerateObjectsUsingBlock:^(UITouch *t, NSUInteger i, BOOL *stop){
      if(i < at.count) [t _setLocationInWindow:at[i].CGPointValue resetPrevious:NO];
      [t setTimestamp:now]; [t setPhase:move ? UITouchPhaseMoved : [phase isEqual:@"cancel"] ? UITouchPhaseCancelled : UITouchPhaseEnded];
    }];
  }
  CFTypeRef said = glass(held);
  if(!said) return @"this iOS makes its touches in another way";
  UIEvent *event = [UIApplication.sharedApplication _touchesEvent];
  [event _clearTouches]; [event _setHIDEvent:said];
  for(UITouch *t in held){ [t _setHidEvent:said]; [event _addTouch:t forDelayedDelivery:NO]; }
  [UIApplication.sharedApplication sendEvent:event];
  CFRelease(said);
  if(![phase isEqual:@"down"] && ![phase isEqual:@"move"]) [held removeAllObjects];
  return nil;
}
