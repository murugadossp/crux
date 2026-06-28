import React, { useState, useRef, useEffect } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, ScrollView, Dimensions, NativeSyntheticEvent, NativeScrollEvent, Platform, Modal, TextInput, KeyboardAvoidingView, Animated, PanResponder, Alert } from 'react-native';
import { Task, getTasksByQuadrant, createTask, updateTask, softDeleteTask } from '../services/database';
import { Check, Play, Plus, ArrowLeft, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface MatrixScreenProps {
  onStartFocus: (task: Task) => void;
}

/**
 * Custom Swipe-to-Delete row wrapper using native PanResponder and Animated APIs.
 * Avoids bulky third-party libraries while maintaining 60fps native performance.
 */
interface SwipeableRowProps {
  children: React.ReactNode;
  onDelete: () => void;
}

function SwipeableRow({ children, onDelete }: SwipeableRowProps) {
  const pan = useRef(new Animated.ValueXY()).current;
  const isOpenRef = useRef<boolean>(false);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Capture horizontal swipes, ignore small taps/vertical scroll
        return Math.abs(gestureState.dx) > 10 && Math.abs(gestureState.dy) < 8;
      },
      onPanResponderGrant: () => {
        pan.extractOffset();
      },
      onPanResponderMove: (_, gestureState) => {
        // Calculate new X offset (only allow swiping to the left)
        let newX = gestureState.dx;
        if (isOpenRef.current) {
          newX = gestureState.dx - 80;
        }
        
        // Clamp swipe width
        const clampedX = Math.max(Math.min(newX, 0), -120);
        pan.setValue({ x: clampedX, y: 0 });
      },
      onPanResponderRelease: (_, gestureState) => {
        pan.flattenOffset();
        const swipeThreshold = -40;
        const currentX = (pan.x as any)._value;

        if (currentX < swipeThreshold) {
          // Snap Open to show Delete button
          Animated.spring(pan, {
            toValue: { x: -80, y: 0 },
            useNativeDriver: true,
            tension: 40,
            friction: 7,
          }).start();
          isOpenRef.current = true;
        } else {
          // Snap Close
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
            tension: 40,
            friction: 7,
          }).start();
          isOpenRef.current = false;
        }
      },
    })
  ).current;

  const handleClose = () => {
    Animated.spring(pan, {
      toValue: { x: 0, y: 0 },
      useNativeDriver: true,
    }).start();
    isOpenRef.current = false;
  };

  return (
    <View style={styles.swipeContainer}>
      {/* Background Delete Button Action */}
      <View style={styles.deleteBackground}>
        <TouchableOpacity
          style={styles.deleteButtonAction}
          onPress={() => {
            handleClose();
            onDelete();
          }}
          activeOpacity={0.8}
        >
          <Trash2 size={18} color="#fff" />
          <Text style={styles.deleteButtonTextAction}>DELETE</Text>
        </TouchableOpacity>
      </View>

      {/* Swipeable Foreground Card */}
      <Animated.View
        style={[
          styles.swipeForeground,
          { transform: [{ translateX: pan.x }] }
        ]}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

export default function MatrixScreen({ onStartFocus }: MatrixScreenProps) {
  // Navigation & View states
  const [viewMode, setViewMode] = useState<'grid' | 'pager'>('grid'); // 'grid' = 2x2 home, 'pager' = expanded list
  const [activeTab, setActiveTab] = useState<number>(0); // 0 = Q1, 1 = Q2, 2 = Q3, 3 = Q4
  const [tasks, setTasks] = useState<{ [key: number]: Task[] }>({ 1: [], 2: [], 3: [], 4: [] });
  
  // Slide-up Task Creation sheet state
  const [isAddModalVisible, setIsAddModalVisible] = useState<boolean>(false);
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [newTaskNotes, setNewTaskNotes] = useState<string>('');
  const [selectedAddQuadrant, setSelectedAddQuadrant] = useState<number>(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dueDateType, setDueDateType] = useState<'today' | 'tomorrow' | 'none' | 'custom'>('none');
  const [customDueDate, setCustomDueDate] = useState<string>('');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isQuickMenuVisible, setIsQuickMenuVisible] = useState<boolean>(false);
  const [selectedMenuTask, setSelectedMenuTask] = useState<Task | null>(null);
  
  const scrollViewRef = useRef<ScrollView>(null);
  const isScrollingRef = useRef<boolean>(false);

  // Load tasks on mount
  useEffect(() => {
    reloadAllTasks();
  }, []);

  const reloadAllTasks = () => {
    setTasks({
      1: getTasksByQuadrant(1),
      2: getTasksByQuadrant(2),
      3: getTasksByQuadrant(3),
      4: getTasksByQuadrant(4),
    });
  };

  // Quadrant metadata details
  const quadrants = [
    { id: 1, label: 'Q1', title: 'DO FIRST', color: '#FF4C60', desc: 'Urgent & Important' },
    { id: 2, label: 'Q2', title: 'SCHEDULE', color: '#00E676', desc: 'Important, Not Urgent' },
    { id: 3, label: 'Q3', title: 'DELEGATE', color: '#FFB300', desc: 'Urgent, Not Important' },
    { id: 4, label: 'Q4', title: 'ELIMINATE', color: '#78909C', desc: 'Not Urgent & Not Important' },
  ];

  // Grid Cell Expansion
  const handleGridCellPress = (index: number) => {
    setActiveTab(index);
    setViewMode('pager');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // Scroll to the selected page on the next layout cycle
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ x: index * SCREEN_WIDTH, animated: false });
    }, 50);
  };

  // Pager Scroll Swiping
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(contentOffsetX / SCREEN_WIDTH);
    if (index !== activeTab && index >= 0 && index < 4) {
      setActiveTab(index);
    }
  };

  const handleTabPress = (index: number) => {
    if (isScrollingRef.current) return;
    setActiveTab(index);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    scrollViewRef.current?.scrollTo({ x: index * SCREEN_WIDTH, animated: true });
  };

  // Task Operations
  const handleOpenAddModal = (defaultQuadrant: number) => {
    setEditingTask(null);
    setSelectedAddQuadrant(defaultQuadrant);
    setNewTaskTitle('');
    setNewTaskNotes('');
    setDueDateType('none');
    setCustomDueDate('');
    setIsAddModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleOpenEditModal = (task: Task) => {
    setEditingTask(task);
    setSelectedAddQuadrant(task.quadrant);
    setNewTaskTitle(task.title);
    setNewTaskNotes(task.notes || '');
    
    // Parse due date type
    if (!task.due_date) {
      setDueDateType('none');
      setCustomDueDate('');
    } else if (task.due_date === new Date().toISOString().split('T')[0]) {
      setDueDateType('today');
      setCustomDueDate('');
    } else if (task.due_date === new Date(Date.now() + 86400000).toISOString().split('T')[0]) {
      setDueDateType('tomorrow');
      setCustomDueDate('');
    } else {
      setDueDateType('custom');
      setCustomDueDate(task.due_date);
    }
    
    setIsAddModalVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    
    let dueDateVal: string | null = null;
    if (dueDateType === 'today') {
      dueDateVal = new Date().toISOString().split('T')[0];
    } else if (dueDateType === 'tomorrow') {
      dueDateVal = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    } else if (dueDateType === 'custom') {
      dueDateVal = customDueDate.trim() || null;
    }

    if (editingTask) {
      // Edit / Update Mode
      updateTask({
        id: editingTask.id,
        title: newTaskTitle.trim(),
        notes: newTaskNotes.trim(),
        quadrant: selectedAddQuadrant,
        due_date: dueDateVal,
      });
    } else {
      // Create Mode
      createTask({
        id: `task_${Date.now()}`,
        title: newTaskTitle.trim(),
        notes: newTaskNotes.trim(),
        quadrant: selectedAddQuadrant,
        completed: 0,
        duration_seconds: 1200, // default focus: 20 mins
        due_date: dueDateVal,
      });
    }

    // Close the sheet
    setIsAddModalVisible(false);
    setNewTaskTitle('');
    setNewTaskNotes('');
    setDueDateType('none');
    setCustomDueDate('');
    
    // Auto-navigate to the quadrant list we just added/moved the task to
    const targetIndex = selectedAddQuadrant - 1;
    setActiveTab(targetIndex);
    setViewMode('pager');
    
    // Set visual confirmation toast (renders as overlay on main list view)
    const successMsg = editingTask 
      ? `Task updated in ${getActiveAddQuadrantTitle()}` 
      : `Added task to ${getActiveAddQuadrantTitle()}`;
    setToastMessage(successMsg);
    
    setEditingTask(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    reloadAllTasks();

    // Scroll to the active page
    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ x: targetIndex * SCREEN_WIDTH, animated: true });
    }, 100);

    // Auto-clear toast after 2 seconds
    setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  // Quick actions menu handlers (Screen 09 / 10 popup menu)
  const handleOpenQuickMenu = (task: Task) => {
    setSelectedMenuTask(task);
    setIsQuickMenuVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleQuickShiftQuadrant = (quadrant: number) => {
    if (!selectedMenuTask) return;
    
    updateTask({ id: selectedMenuTask.id, quadrant });
    setIsQuickMenuVisible(false);

    // Auto-navigate to the new quadrant list
    const targetIndex = quadrant - 1;
    setActiveTab(targetIndex);
    setViewMode('pager');
    
    const quadrantTitle = quadrants.find(q => q.id === quadrant)?.title || 'DO FIRST';
    setToastMessage(`Moved task to ${quadrantTitle}`);
    
    setSelectedMenuTask(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    reloadAllTasks();

    setTimeout(() => {
      scrollViewRef.current?.scrollTo({ x: targetIndex * SCREEN_WIDTH, animated: true });
    }, 100);

    setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  const handleQuickShiftDate = (type: 'today' | 'tomorrow' | 'none') => {
    if (!selectedMenuTask) return;

    let dueDateVal: string | null = null;
    if (type === 'today') {
      dueDateVal = new Date().toISOString().split('T')[0];
    } else if (type === 'tomorrow') {
      dueDateVal = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    }

    updateTask({ id: selectedMenuTask.id, due_date: dueDateVal });
    setIsQuickMenuVisible(false);
    
    setToastMessage(`Due date updated`);
    setSelectedMenuTask(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    reloadAllTasks();

    setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  const handleQuickMenuEdit = () => {
    if (!selectedMenuTask) return;
    const task = selectedMenuTask;
    setIsQuickMenuVisible(false);
    setSelectedMenuTask(null);
    setTimeout(() => {
      handleOpenEditModal(task);
    }, 100);
  };

  const handleQuickMenuDelete = () => {
    if (!selectedMenuTask) return;
    const taskId = selectedMenuTask.id;
    setIsQuickMenuVisible(false);
    setSelectedMenuTask(null);
    setTimeout(() => {
      Alert.alert(
        "Delete Task",
        "Are you sure you want to delete this task?",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: () => handleDeleteTask(taskId) }
        ]
      );
    }, 100);
  };

  const handleToggleComplete = (task: Task) => {
    const updatedStatus = task.completed === 0 ? 1 : 0;
    updateTask({ id: task.id, completed: updatedStatus });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    reloadAllTasks();
  };

  const handleDeleteTask = (id: string) => {
    softDeleteTask(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    reloadAllTasks();
  };

  // Render 2x2 Grid View (Screen 01)
  const renderGridView = () => {
    return (
      <View style={styles.gridContainer}>
        <View style={styles.gridRow}>
          {/* Q1: Do First */}
          <TouchableOpacity 
            style={[styles.gridCell, { borderColor: 'rgba(255, 76, 96, 0.15)' }]} 
            onPress={() => handleGridCellPress(0)}
            activeOpacity={0.85}
          >
            <View style={styles.gridCellHeader}>
              <Text style={[styles.gridCellTitle, { color: '#FF4C60' }]}>Q1: DO FIRST</Text>
              <View style={[styles.gridIndicator, { backgroundColor: '#FF4C60' }]} />
            </View>
            <ScrollView scrollEnabled={false} style={styles.gridPreviewList}>
              {tasks[1]?.slice(0, 3).map(task => (
                <View key={task.id} style={styles.gridPreviewItem}>
                  <Text numberOfLines={1} style={[styles.gridPreviewText, task.completed === 1 && styles.taskCompletedText]}>
                    • {task.title}
                  </Text>
                </View>
              ))}
              {tasks[1]?.length === 0 && <Text style={styles.gridEmptyText}>No tasks</Text>}
            </ScrollView>
          </TouchableOpacity>

          {/* Q2: Schedule */}
          <TouchableOpacity 
            style={[styles.gridCell, { borderColor: 'rgba(0, 230, 118, 0.15)' }]} 
            onPress={() => handleGridCellPress(1)}
            activeOpacity={0.85}
          >
            <View style={styles.gridCellHeader}>
              <Text style={[styles.gridCellTitle, { color: '#00E676' }]}>Q2: SCHEDULE</Text>
              <View style={[styles.gridIndicator, { backgroundColor: '#00E676' }]} />
            </View>
            <ScrollView scrollEnabled={false} style={styles.gridPreviewList}>
              {tasks[2]?.slice(0, 3).map(task => (
                <View key={task.id} style={styles.gridPreviewItem}>
                  <Text numberOfLines={1} style={[styles.gridPreviewText, task.completed === 1 && styles.taskCompletedText]}>
                    • {task.title}
                  </Text>
                </View>
              ))}
              {tasks[2]?.length === 0 && <Text style={styles.gridEmptyText}>No tasks</Text>}
            </ScrollView>
          </TouchableOpacity>
        </View>

        <View style={styles.gridRow}>
          {/* Q3: Delegate */}
          <TouchableOpacity 
            style={[styles.gridCell, { borderColor: 'rgba(255, 179, 0, 0.15)' }]} 
            onPress={() => handleGridCellPress(2)}
            activeOpacity={0.85}
          >
            <View style={styles.gridCellHeader}>
              <Text style={[styles.gridCellTitle, { color: '#FFB300' }]}>Q3: DELEGATE</Text>
              <View style={[styles.gridIndicator, { backgroundColor: '#FFB300' }]} />
            </View>
            <ScrollView scrollEnabled={false} style={styles.gridPreviewList}>
              {tasks[3]?.slice(0, 3).map(task => (
                <View key={task.id} style={styles.gridPreviewItem}>
                  <Text numberOfLines={1} style={[styles.gridPreviewText, task.completed === 1 && styles.taskCompletedText]}>
                    • {task.title}
                  </Text>
                </View>
              ))}
              {tasks[3]?.length === 0 && <Text style={styles.gridEmptyText}>No tasks</Text>}
            </ScrollView>
          </TouchableOpacity>

          {/* Q4: Eliminate */}
          <TouchableOpacity 
            style={[styles.gridCell, { borderColor: 'rgba(120, 144, 156, 0.15)' }]} 
            onPress={() => handleGridCellPress(3)}
            activeOpacity={0.85}
          >
            <View style={styles.gridCellHeader}>
              <Text style={[styles.gridCellTitle, { color: '#78909C' }]}>Q4: ELIMINATE</Text>
              <View style={[styles.gridIndicator, { backgroundColor: '#78909C' }]} />
            </View>
            <ScrollView scrollEnabled={false} style={styles.gridPreviewList}>
              {tasks[4]?.slice(0, 3).map(task => (
                <View key={task.id} style={styles.gridPreviewItem}>
                  <Text numberOfLines={1} style={[styles.gridPreviewText, task.completed === 1 && styles.taskCompletedText]}>
                    • {task.title}
                  </Text>
                </View>
              ))}
              {tasks[4]?.length === 0 && <Text style={styles.gridEmptyText}>No tasks</Text>}
            </ScrollView>
          </TouchableOpacity>
        </View>

        {/* Floating Action Button for Task Creation */}
        <TouchableOpacity 
          style={styles.fab} 
          onPress={() => handleOpenAddModal(quadrants[activeTab].id)}
          activeOpacity={0.8}
        >
          <Plus size={24} color="#0B0C10" />
        </TouchableOpacity>
      </View>
    );
  };

  // Render Swipe Pager List View (Screen 02)
  const renderPagerView = () => {
    return (
      <View style={styles.container}>
        {/* Top Header & Back Button */}
        <View style={styles.pagerHeader}>
          <TouchableOpacity 
            style={styles.backButton} 
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setViewMode('grid');
              reloadAllTasks();
            }}
            activeOpacity={0.7}
          >
            <ArrowLeft size={20} color="#C5C6C7" />
          </TouchableOpacity>
          <Text style={styles.pagerHeaderTitle}>Quadrant List</Text>
        </View>

        {/* Horizontal Navigation Tabs */}
        <View style={styles.tabContainer}>
          {quadrants.map((q, index) => {
            const isActive = activeTab === index;
            return (
              <TouchableOpacity
                key={q.id}
                style={[
                  styles.tabButton,
                  isActive && { borderBottomColor: q.color, borderBottomWidth: 2.5 }
                ]}
                onPress={() => handleTabPress(index)}
                activeOpacity={0.7}
              >
                <Text 
                  style={[
                    styles.tabLabel, 
                    isActive ? { color: '#fff', fontWeight: '700' } : { color: '#4a4f5a' }
                  ]}
                >
                  {q.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Horizontal Swiping ScrollView */}
        <ScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          style={styles.pager}
          onMomentumScrollBegin={() => { isScrollingRef.current = true; }}
          onMomentumScrollEnd={() => { isScrollingRef.current = false; }}
        >
          {quadrants.map((q, qIndex) => {
            const quadrantTasks = tasks[q.id] || [];
            return (
              <View key={q.id} style={styles.page}>
                {/* Header Information */}
                <View style={styles.quadrantHeader}>
                  <Text style={[styles.quadrantTitle, { color: q.color }]}>
                    {q.title}
                  </Text>
                  <Text style={styles.quadrantDesc}>{q.desc}</Text>
                </View>

                {/* Task Items wrapper with Swipeable Row (Screen 09) */}
                <ScrollView contentContainerStyle={styles.taskList} showsVerticalScrollIndicator={false}>
                  {quadrantTasks.length === 0 ? (
                    <View style={styles.emptyContainer}>
                      <Text style={styles.emptyText}>No tasks in this quadrant.</Text>
                    </View>
                  ) : (
                    quadrantTasks.map((task) => (
                      <SwipeableRow key={task.id} onDelete={() => handleDeleteTask(task.id)}>
                        <View style={styles.taskItem}>
                          {/* Completion Checkbox */}
                          <TouchableOpacity
                            style={[
                              styles.checkbox,
                              task.completed === 1 ? { borderColor: q.color, backgroundColor: q.color } : { borderColor: 'rgba(255,255,255,0.2)' }
                            ]}
                            onPress={() => handleToggleComplete(task)}
                            activeOpacity={0.7}
                          >
                            {task.completed === 1 && <Check size={12} color="#0B0C10" strokeWidth={3} />}
                          </TouchableOpacity>

                          {/* Text Content - Tapping opens Task Editor; Long-Press opens Quick Shift Actions menu */}
                          <TouchableOpacity 
                            style={styles.taskTextContent}
                            onPress={() => handleOpenEditModal(task)}
                            onLongPress={() => handleOpenQuickMenu(task)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.taskTitle, task.completed === 1 && styles.taskCompletedText]}>
                              {task.title}
                            </Text>
                            {task.due_date && (
                              <View style={styles.taskDueDateBadge}>
                                <Text style={styles.taskDueDateText}>
                                  {task.due_date === new Date().toISOString().split('T')[0] ? 'TODAY' : task.due_date}
                                </Text>
                              </View>
                            )}
                          </TouchableOpacity>

                          {/* Explicit Focus Button (⚡) - Purple brand `#BD93F9` consistent on all cards */}
                          <TouchableOpacity 
                            style={styles.focusButton} 
                            onPress={() => {
                              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                              onStartFocus(task);
                            }}
                            activeOpacity={0.75}
                          >
                            <Play size={10} color="#0B0C10" strokeWidth={3} fill="#0B0C10" />
                            <Text style={styles.focusButtonText}>FOCUS</Text>
                          </TouchableOpacity>
                        </View>
                      </SwipeableRow>
                    ))
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>

        {/* Floating Action Button */}
        <TouchableOpacity 
          style={styles.fab} 
          onPress={() => handleOpenAddModal(quadrants[activeTab].id)}
          activeOpacity={0.8}
        >
          <Plus size={24} color="#0B0C10" />
        </TouchableOpacity>
      </View>
    );
  };

  const getActiveAddQuadrantTitle = () => {
    const active = quadrants.find(q => q.id === selectedAddQuadrant);
    return active ? active.title : 'DO FIRST';
  };

  const getActiveAddQuadrantColor = () => {
    const active = quadrants.find(q => q.id === selectedAddQuadrant);
    return active ? active.color : '#FF4C60';
  };

  return (
    <View style={styles.mainContainer}>
      {viewMode === 'grid' ? renderGridView() : renderPagerView()}

      {/* Floating Toast Notification overlay on main screen (Screen 09/10 transition) */}
      {toastMessage && (
        <View style={styles.floatingToast}>
          <Text style={styles.floatingToastText}>{toastMessage}</Text>
        </View>
      )}

      {/* Quick Actions Panel Modal (Screen 09 / Screen 10 Quick-Shift) */}
      <Modal
        visible={isQuickMenuVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsQuickMenuVisible(false)}
      >
        <View style={styles.quickMenuOverlay}>
          <TouchableOpacity 
            style={styles.modalBackgroundDismiss} 
            activeOpacity={1} 
            onPress={() => setIsQuickMenuVisible(false)} 
          />
          <View style={styles.quickMenuCard}>
            <Text style={styles.quickMenuHeader}>QUICK ACTIONS</Text>
            {selectedMenuTask && (
              <Text numberOfLines={1} style={styles.quickMenuTaskTitle}>
                "{selectedMenuTask.title}"
              </Text>
            )}
            
            <View style={styles.quickMenuDivider} />

            {/* Shift Quadrant Section */}
            <Text style={styles.quickMenuSectionLabel}>CHANGE PRIORITY</Text>
            <View style={styles.quickMenuRow}>
              {quadrants.map(q => (
                <TouchableOpacity
                  key={q.id}
                  style={[
                    styles.quickMenuPill,
                    selectedMenuTask?.quadrant === q.id 
                      ? { borderColor: q.color, backgroundColor: q.color + '22' } 
                      : { borderColor: 'rgba(255,255,255,0.08)' }
                  ]}
                  onPress={() => handleQuickShiftQuadrant(q.id)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.selectorPillIndicator, { backgroundColor: q.color }]} />
                  <Text style={[styles.quickMenuPillText, { color: q.color }]}>{q.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Shift Date Section */}
            <Text style={styles.quickMenuSectionLabel}>CHANGE DUE DATE</Text>
            <View style={styles.quickMenuRow}>
              {[
                { id: 'none', label: 'NO DATE' },
                { id: 'today', label: 'TODAY' },
                { id: 'tomorrow', label: 'TOMORROW' }
              ].map(type => (
                <TouchableOpacity
                  key={type.id}
                  style={styles.quickMenuDatePill}
                  onPress={() => handleQuickShiftDate(type.id as any)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickMenuDatePillText}>{type.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.quickMenuDivider} />

            {/* Edit / Delete Footer Row */}
            <View style={styles.quickMenuFooterRow}>
              <TouchableOpacity 
                style={styles.quickMenuEditBtn}
                onPress={handleQuickMenuEdit}
                activeOpacity={0.7}
              >
                <Text style={styles.quickMenuEditBtnText}>Edit Details</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.quickMenuDeleteBtn}
                onPress={handleQuickMenuDelete}
                activeOpacity={0.7}
              >
                <Text style={styles.quickMenuDeleteBtnText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Slide-Up Task Creation Sheet Modal (Screen 04 / Screen 10 layout) */}
      <Modal
        visible={isAddModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsAddModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity 
            style={styles.modalBackgroundDismiss} 
            activeOpacity={1} 
            onPress={() => setIsAddModalVisible(false)} 
          />
          <KeyboardAvoidingView 
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalSheetContainer}
          >
            {/* Slide Bar */}
            <View style={styles.sheetSlideBar} />

            {/* Custom Header */}
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetSubLabel}>{editingTask ? 'EDITING TASK' : 'ADDING TO'}</Text>
                <View style={styles.sheetQuadrantHeaderInfo}>
                  <View style={[styles.sheetActiveIndicator, { backgroundColor: getActiveAddQuadrantColor(), shadowColor: getActiveAddQuadrantColor() }]} />
                  <Text style={styles.sheetActiveTitle}>{getActiveAddQuadrantTitle()}</Text>
                  <View style={[styles.sheetActiveBadge, { backgroundColor: getActiveAddQuadrantColor() + '1A' }]}>
                    <Text style={[styles.sheetActiveBadgeText, { color: getActiveAddQuadrantColor() }]}>
                      Q{selectedAddQuadrant}
                    </Text>
                  </View>
                </View>
              </View>
              <TouchableOpacity onPress={() => setIsAddModalVisible(false)}>
                <Text style={styles.sheetCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>

            {/* Target Quadrant Pill Selector */}
            <View style={styles.quadrantSelectorRow}>
              {quadrants.map(q => {
                const isSelected = selectedAddQuadrant === q.id;
                return (
                  <TouchableOpacity
                    key={q.id}
                    style={[
                      styles.selectorPill,
                      isSelected 
                        ? { borderColor: q.color, backgroundColor: q.color + '1A' } 
                        : { borderColor: 'rgba(255, 255, 255, 0.08)' }
                    ]}
                    onPress={() => {
                      setSelectedAddQuadrant(q.id);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.selectorPillIndicator, { backgroundColor: q.color }]} />
                    <Text 
                      style={[
                        styles.selectorPillText,
                        isSelected ? { color: q.color, fontWeight: '700' } : { color: '#8b939d' }
                      ]}
                    >
                      Q{q.id}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Title text input */}
            <TextInput
              style={styles.sheetTitleInput}
              placeholder="Task Title (e.g. Plan Q3 roadmap)"
              placeholderTextColor="#5a626d"
              value={newTaskTitle}
              onChangeText={setNewTaskTitle}
              autoFocus={true}
            />

             {/* Notes/description text input */}
            <TextInput
              style={styles.sheetNotesInput}
              placeholder="Add description/notes..."
              placeholderTextColor="#4a4f5a"
              value={newTaskNotes}
              onChangeText={setNewTaskNotes}
              multiline={true}
              numberOfLines={2}
              returnKeyType="done"
            />

            {/* Due Date Selector */}
            <View style={styles.quadrantSelectorWrapper}>
              <Text style={styles.quadrantSelectorLabel}>DUE DATE</Text>
              <View style={styles.quadrantSelectorRow}>
                {[
                  { id: 'none', label: 'NO DATE' },
                  { id: 'today', label: 'TODAY' },
                  { id: 'tomorrow', label: 'TOMORROW' },
                  { id: 'custom', label: 'CUSTOM' }
                ].map((type) => {
                  const isSelected = dueDateType === type.id;
                  return (
                    <TouchableOpacity
                      key={type.id}
                      style={[
                        styles.selectorPill,
                        isSelected 
                          ? { borderColor: '#BD93F9', backgroundColor: 'rgba(189, 147, 249, 0.15)' } 
                          : { borderColor: 'rgba(255, 255, 255, 0.08)' }
                      ]}
                      onPress={() => {
                        setDueDateType(type.id as any);
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text 
                        style={[
                          styles.selectorPillText,
                          isSelected ? { color: '#BD93F9', fontWeight: '700' } : { color: '#8b939d' }
                        ]}
                      >
                        {type.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Custom Date Input (Only visible when CUSTOM is selected) */}
            {dueDateType === 'custom' && (
              <TextInput
                style={styles.sheetTitleInput}
                placeholder="YYYY-MM-DD (e.g. 2026-07-04)"
                placeholderTextColor="#5a626d"
                value={customDueDate}
                onChangeText={setCustomDueDate}
                returnKeyType="done"
              />
            )}

            {/* Create Task button */}
            <TouchableOpacity 
              style={[styles.sheetCreateBtn, !newTaskTitle.trim() && styles.sheetCreateBtnDisabled]}
              onPress={handleAddTask}
              disabled={!newTaskTitle.trim()}
              activeOpacity={0.8}
            >
              <Text style={styles.sheetCreateBtnText}>{editingTask ? 'Save Changes' : 'Create Task'}</Text>
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#0B0C10',
  },
  container: {
    flex: 1,
  },
  
  // 2x2 Grid Layout (Screen 01)
  gridContainer: {
    flex: 1,
    padding: 16,
    gap: 14,
    justifyContent: 'center',
    paddingBottom: 40,
  },
  gridRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 14,
  },
  gridCell: {
    flex: 1,
    backgroundColor: '#1F2833',
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 15,
    justifyContent: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  gridCellHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    paddingBottom: 6,
  },
  gridCellTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    letterSpacing: 0.5,
  },
  gridIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  gridPreviewList: {
    flex: 1,
  },
  gridPreviewItem: {
    marginVertical: 4,
  },
  gridPreviewText: {
    color: '#C5C6C7',
    fontSize: 12,
    fontWeight: '500',
  },
  gridEmptyText: {
    color: '#4a4f5a',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 10,
  },

  // Floating Action Button (FAB)
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    backgroundColor: '#BD93F9',
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },

  // Expanded Pager Styles (Screen 02)
  pagerHeader: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 16,
  },
  backButton: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  pagerHeaderTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  tabContainer: {
    flexDirection: 'row',
    height: 44,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    letterSpacing: 1,
  },
  pager: {
    flex: 1,
  },
  page: {
    width: SCREEN_WIDTH,
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 16,
  },
  quadrantHeader: {
    marginBottom: 18,
  },
  quadrantTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  quadrantDesc: {
    color: '#8b939d',
    fontSize: 12.5,
    marginTop: 3,
  },
  taskList: {
    paddingBottom: 90,
  },
  emptyContainer: {
    paddingVertical: 80,
    alignItems: 'center',
  },
  emptyText: {
    color: '#4a4f5a',
    fontSize: 13,
    textAlign: 'center',
  },
  
  // Custom Swipeable Container Styles (Screen 09)
  swipeContainer: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 15,
    marginBottom: 12,
  },
  deleteBackground: {
    position: 'absolute',
    inset: 0,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: '#FF4C60',
    borderRadius: 15,
  },
  deleteButtonAction: {
    width: 80,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF4C60',
    gap: 4,
  },
  deleteButtonTextAction: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  swipeForeground: {
    backgroundColor: '#0B0C10',
    borderRadius: 15,
  },

  taskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2833',
    borderRadius: 15,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  taskTextContent: {
    flex: 1,
    justifyContent: 'center',
  },
  taskTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
    paddingRight: 10,
  },
  taskCompletedText: {
    color: '#4a4f5a',
    textDecorationLine: 'line-through',
  },
  focusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#BD93F9',
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  focusButtonText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    letterSpacing: 0.5,
  },

  // Dedicated Slide-Up Modal Sheet Styles (Screen 10)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 6, 9, 0.55)',
    justifyContent: 'flex-end',
  },
  modalBackgroundDismiss: {
    flex: 1,
  },
  modalSheetContainer: {
    backgroundColor: '#15171c',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 11,
    paddingBottom: Platform.OS === 'ios' ? 44 : 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
  },
  sheetSlideBar: {
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#3a414b',
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  sheetSubLabel: {
    color: '#5a626d',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  sheetQuadrantHeaderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  sheetActiveIndicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
  },
  sheetActiveTitle: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '700',
  },
  sheetActiveBadge: {
    paddingVertical: 1,
    paddingHorizontal: 7,
    borderRadius: 6,
  },
  sheetActiveBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  sheetCancelText: {
    color: '#8b939d',
    fontSize: 14,
  },
  quadrantSelectorWrapper: {
    marginVertical: 14,
  },
  quadrantSelectorLabel: {
    color: '#8b939d',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  
  // Selector pills
  quadrantSelectorRow: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 14,
  },
  selectorPill: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
    gap: 5,
  },
  selectorPillIndicator: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  selectorPillText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  
  // Sheet input row (Screen 10)
  sheetInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0B0C10',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(189, 147, 249, 0.55)',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 6,
    gap: 11,
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  sheetTitleInput: {
    backgroundColor: '#0B0C10',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    color: '#fff',
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    fontFamily: Platform.OS === 'ios' ? 'Space Grotesk' : 'sans-serif',
  },
  sheetNotesInput: {
    backgroundColor: '#0B0C10',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    color: '#C5C6C7',
    fontSize: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 20,
    height: 70,
    textAlignVertical: 'top',
    fontFamily: Platform.OS === 'ios' ? 'Space Grotesk' : 'sans-serif',
  },
  sheetCreateBtn: {
    backgroundColor: '#BD93F9',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#BD93F9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  sheetCreateBtnDisabled: {
    opacity: 0.35,
  },
  sheetCreateBtnText: {
    color: '#0B0C10',
    fontSize: 14.5,
    fontWeight: '700',
  },
  floatingToast: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 60 : 40,
    left: 20,
    right: 20,
    backgroundColor: '#15171c',
    borderWidth: 1.5,
    borderColor: '#00E676',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    zIndex: 99999,
    elevation: 10,
  },
  floatingToastText: {
    color: '#00E676',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    letterSpacing: 0.5,
  },
  taskDueDateBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(189, 147, 249, 0.12)',
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 5,
    marginTop: 6,
  },
  taskDueDateText: {
    color: '#BD93F9',
    fontSize: 9.5,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    fontWeight: '700',
  },
  quickMenuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 6, 9, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  quickMenuCard: {
    width: '100%',
    backgroundColor: '#15171c',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(189, 147, 249, 0.25)',
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
  },
  quickMenuHeader: {
    color: '#8b939d',
    fontSize: 10.5,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    fontWeight: '700',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  quickMenuTaskTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 8,
  },
  quickMenuDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginVertical: 14,
  },
  quickMenuSectionLabel: {
    color: '#5a626d',
    fontSize: 9.5,
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
  },
  quickMenuRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  quickMenuPill: {
    flex: 1,
    height: 36,
    borderWidth: 1.5,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.1)',
  },
  quickMenuPillText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  quickMenuDatePill: {
    flex: 1,
    height: 36,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
  },
  quickMenuDatePillText: {
    color: '#C5C6C7',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Space Mono' : 'monospace',
  },
  quickMenuFooterRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickMenuEditBtn: {
    flex: 1,
    height: 42,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMenuEditBtnText: {
    color: '#C5C6C7',
    fontSize: 13,
    fontWeight: '700',
  },
  quickMenuDeleteBtn: {
    flex: 1,
    height: 42,
    backgroundColor: 'rgba(255, 76, 96, 0.1)',
    borderWidth: 1,
    borderColor: '#FF4C60',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMenuDeleteBtnText: {
    color: '#FF4C60',
    fontSize: 13,
    fontWeight: '700',
  },
});
